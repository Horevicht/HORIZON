#!/usr/bin/env python3
# HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
# código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
# Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import argparse, http.client, http.server, hmac, json, os, pathlib, re, select, socket, tempfile, threading, time, urllib.parse, uuid
PORT = int(os.environ.get("HOREROUTE_PORT", "31416"))
_UP = os.environ.get("HOREROUTE_UPSTREAM", "http://127.0.0.1:31420")
_UP = _UP if "://" in _UP else "http://127.0.0.1:" + _UP
_UPU = urllib.parse.urlsplit(_UP)
UPSTREAM_HOST = _UPU.hostname or "127.0.0.1"
UPSTREAM = _UPU.port or 31420
VERSION = "1.0.0"
LOCAL = "claude-3-5-haiku-20241022"
LEGACY_LOCAL = "claude-sonnet-4-5"
LOCAL_LABEL = "HoreOLLAMA"
OLLAMA_MODEL = "gemma4:12b"
OLLAMA_HOST = os.environ.get("HOREROUTE_OLLAMA_HOST", "127.0.0.1")
OLLAMA_PORT = 11434
# Single idle knob: Ollama unloads the model this long after the last request,
# which is what frees the HoreBox to suspend.
KEEP_ALIVE = os.environ.get("HOREROUTE_KEEP_ALIVE", "10m")
WAKE_TIMEOUT = float(os.environ.get("HOREROUTE_WAKE_TIMEOUT", "60"))
WAKE_PORT = int(os.environ.get("HOREROUTE_WAKE_PORT", "9"))
WAKE_MAC = os.environ.get("HOREROUTE_WAKE_MAC", "")
WAKE_BROADCAST = os.environ.get("HOREROUTE_WAKE_BROADCAST", "192.168.0.255")
CANON = [
    ('claude-opus-5-6', 'auto:amd', 'HoreAMD', 'opus'),
    ('claude-sonnet-4-6', 'auto:nvidia', 'HoreNVIDIA', 'sonnet'),
    ('claude-haiku-5-5', 'auto', 'HoreAUTO', 'haiku'),
]
ALIASES = {mid:(route,label) for mid,route,label,_ in CANON}
ALIASES[LOCAL] = (OLLAMA_MODEL, LOCAL_LABEL)
ALIASES[LEGACY_LOCAL] = ALIASES[LOCAL]
def now(): return time.strftime('%Y-%m-%dT%H:%M:%S%z')

HOP = {'connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade','host','content-length','expect'}
class Stop(Exception):
    pass
def need(ok, message):
    if not ok:
        raise Stop(message)

LOCAL_SYSTEM_BUDGET = 14000
LOCAL_MESSAGES_BUDGET = 24000
LOCAL_TOTAL_BUDGET = 52000
LOCAL_RECENT_MESSAGES = 8
LOCAL_TOOL_LIMIT = 8
REMOTE_SYSTEM_BUDGET = 36000
REMOTE_MESSAGES_BUDGET = 24000
REMOTE_TOTAL_BUDGET = 90000
REMOTE_TOOL_LIMIT = 8
LOCAL_CONTEXT_NOTE = (
    '\n\n[Gateway: priorize o pedido atual e o histórico recente; '
    'interprete frases incompletas, referências culturais e cantigas pelo contexto '
    'antes de pedir esclarecimento; quando houver uma referência provável, mencione-a '
    'como hipótese e confirme. Mantenha o raciocínio, mas não invente ações.]'
)
TOOL_INTENT = re.compile(
    r'\b(use|usar|execute|executar|abra|abrir|edite|editar|crie|criar|envie|enviar|'
    r'pesquise|pesquisar|busque|buscar|procure|procurar|agende|agendar|lembre|'
    r'lembrete|calendário|calendario|email|e-mail|arquivo|pasta|navegador|site|'
    r'planilha|código|codigo|terminal|rodar|rode|gere|gerar|salve|salvar)\b',
    re.IGNORECASE)

def message_text(message):
    content = message.get('content') if isinstance(message, dict) else None
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = [item.get('text', '') for item in content
                 if isinstance(item, dict) and item.get('type') == 'text'
                 and isinstance(item.get('text'), str)]
        return ''.join(parts)
    return ''

def clip_text(text, budget, head_ratio=.7):
    """Clip by characters while preserving both the beginning and the tail."""
    if not isinstance(text, str) or len(text) <= budget:
        return text
    head = max(1, int(budget * head_ratio))
    tail = max(1, budget - head)
    return (text[:head] + '\n\n[... contexto intermediário reduzido pelo gateway ...]\n\n'
            + text[-tail:])

def latest_user_text(messages):
    if not isinstance(messages, list):
        return ''
    for message in reversed(messages):
        if isinstance(message, dict) and message.get('role') == 'user':
            return message_text(message)
    return ''

def compact_system(system, budget=LOCAL_SYSTEM_BUDGET):
    raw = system
    if isinstance(system, list):
        parts = []
        for block in system:
            if isinstance(block, dict) and isinstance(block.get('text'), str):
                parts.append(block['text'])
        raw = '\n\n'.join(parts)
    if not isinstance(raw, str):
        return raw, False
    if len(raw) <= budget:
        return raw, False
    return clip_text(raw, budget) + LOCAL_CONTEXT_NOTE, True

def tool_words(tool):
    if not isinstance(tool, dict):
        return set()
    text = ' '.join(str(tool.get(key, '')) for key in ('name', 'description'))
    return {word.casefold() for word in re.findall(r'[\wÀ-ÿ]{3,}', text)}

def compact_tools(obj, query, tool_limit=LOCAL_TOOL_LIMIT):
    tools = obj.get('tools')
    if not isinstance(tools, list) or not tools:
        return False
    choice = obj.get('tool_choice')
    explicit = isinstance(choice, dict) and choice.get('type') not in (None, 'auto')
    query_words = {word.casefold() for word in re.findall(r'[\wÀ-ÿ]{3,}', query)}
    prior_tool_exchange = any(
        isinstance(message, dict) and isinstance(message.get('content'), list)
        and any(isinstance(block, dict) and block.get('type') in ('tool_use', 'tool_result')
                for block in message['content'])
        for message in (obj.get('messages') or []))
    intent = bool(TOOL_INTENT.search(query)) or explicit or prior_tool_exchange
    scored = []
    for index, tool in enumerate(tools):
        score = len(query_words & tool_words(tool))
        scored.append((score, -index, tool))
    scored.sort(reverse=True, key=lambda item: (item[0], item[1]))
    # Ordinary prose should not pay for dozens of schemas. Keep tools when the
    # request has an action signal, or when the client explicitly selected one.
    if not intent:
        obj.pop('tools', None)
        obj.pop('tool_choice', None)
        return True
    selected = [item[2] for item in scored[:tool_limit]]
    compacted = []
    for tool in selected:
        if not isinstance(tool, dict):
            continue
        item = {'name': tool.get('name', ''),
                'description': clip_text(str(tool.get('description', '')), 700),
                'input_schema': tool.get('input_schema', {'type': 'object'})}
        compacted.append(item)
    obj['tools'] = compacted
    if not compacted:
        obj.pop('tool_choice', None)
    return len(compacted) != len(tools)

def compact_message(message, budget):
    if not isinstance(message, dict):
        return message
    result = dict(message)
    content = result.get('content')
    if isinstance(content, str):
        result['content'] = clip_text(content, budget)
    elif isinstance(content, list):
        blocks = []
        remaining = budget
        for block in content:
            if isinstance(block, dict) and isinstance(block.get('text'), str):
                text = clip_text(block['text'], max(200, remaining))
                block = dict(block)
                block['text'] = text
                remaining -= len(text)
            blocks.append(block)
            if remaining <= 0:
                break
        result['content'] = blocks
    return result

def compact_messages(obj, messages_budget=LOCAL_MESSAGES_BUDGET):
    messages = obj.get('messages')
    if not isinstance(messages, list):
        return False
    encoded = json.dumps(messages, ensure_ascii=False, separators=(',', ':'))
    if len(encoded) <= messages_budget:
        return False
    recent = messages[-LOCAL_RECENT_MESSAGES:]
    older = messages[:-LOCAL_RECENT_MESSAGES]
    excerpts = []
    for message in older:
        if not isinstance(message, dict):
            continue
        text = clip_text(message_text(message).strip(), 900, .55)
        if text:
            excerpts.append(f"{message.get('role', 'unknown')}: {text}")
    prefix = ('[Histórico anterior compactado pelo gateway; os turnos recentes '
              'seguem preservados abaixo.]\n' + '\n'.join(excerpts)) if excerpts else ''
    has_prefix = bool(prefix)
    compacted = ([{'role': 'user', 'content': clip_text(prefix, 4000)}] if has_prefix else []) + recent
    # If the latest turns alone are unusually large, discard oldest recent turns
    # first; the current user turn is always retained.
    while len(json.dumps(compacted, ensure_ascii=False, separators=(',', ':'))) > messages_budget and len(compacted) > 4:
        del compacted[1 if has_prefix else 0]
    # A single enormous current turn must not bypass the budget. Preserve its
    # edges and keep the most recent turn as the largest item.
    if len(json.dumps(compacted, ensure_ascii=False, separators=(',', ':'))) > messages_budget:
        for index, message in enumerate(compacted[:-1]):
            compacted[index] = compact_message(message, 1200)
        compacted[-1] = compact_message(compacted[-1], 12000)
    while len(json.dumps(compacted, ensure_ascii=False, separators=(',', ':'))) > messages_budget and len(compacted) > 1:
        del compacted[0]
    if len(json.dumps(compacted, ensure_ascii=False, separators=(',', ':'))) > messages_budget:
        compacted[-1] = compact_message(compacted[-1], 4000)
    obj['messages'] = compacted
    return True

def compact_context(obj, system_budget, messages_budget, total_budget, tool_limit):
    messages = obj.get('messages') or []
    system, system_changed = compact_system(obj.get('system', ''), system_budget)
    if not isinstance(system, str) or not system.strip():
        system = LOCAL_CONTEXT_NOTE.strip()
        system_changed = True
    if system_changed:
        obj['system'] = system
    query = latest_user_text(messages)
    tools_changed = compact_tools(obj, query, tool_limit)
    messages_changed = compact_messages(obj, messages_budget)
    # A second pass uses the post-compaction latest turn and keeps the complete
    # request under a predictable envelope for the local model.
    encoded = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    if len(encoded) > total_budget:
        obj['messages'] = obj.get('messages', [])[-4:]
        if isinstance(obj.get('system'), str):
            obj['system'] = clip_text(obj['system'], max(4000, int(system_budget * .8))) + LOCAL_CONTEXT_NOTE
        if isinstance(obj.get('tools'), list):
            obj['tools'] = obj['tools'][:4]
    return system_changed or tools_changed or messages_changed

def compact_local_context(obj):
    return compact_context(obj, LOCAL_SYSTEM_BUDGET, LOCAL_MESSAGES_BUDGET,
                            LOCAL_TOTAL_BUDGET, LOCAL_TOOL_LIMIT)

def compact_remote_context(obj):
    return compact_context(obj, REMOTE_SYSTEM_BUDGET, REMOTE_MESSAGES_BUDGET,
                            REMOTE_TOTAL_BUDGET, REMOTE_TOOL_LIMIT)

def headers_without_hop(headers):
    connection=set()
    for key,val in headers:
        if key.lower()=='connection':connection.update(x.strip().lower() for x in val.split(','))
    return {k:v for k,v in headers if k.lower() not in HOP|connection}

class HorePower:
    """Wakes the HoreBox on a request; Ollama unloads the model after KEEP_ALIVE of idleness."""
    def __init__(self, host, mac=WAKE_MAC, broadcast=WAKE_BROADCAST, port=OLLAMA_PORT,
                 wake_timeout=WAKE_TIMEOUT, wake_port=WAKE_PORT,
                 keep_alive=KEEP_ALIVE, log=print):
        self.host = host
        self.port = port
        self.mac = mac
        self.broadcast = broadcast
        self.wake_port = wake_port
        self.wake_timeout = wake_timeout
        self.keep_alive = keep_alive
        self.log = log

    def ping(self):
        """True when the Ollama service answers, which also means the machine is awake."""
        try:
            conn = http.client.HTTPConnection(self.host, self.port, timeout=3)
            try:
                conn.request('GET', '/api/version')
                return conn.getresponse().status == 200
            finally:
                conn.close()
        except (OSError, http.client.HTTPException):
            return False

    def magic_packet(self):
        """Send the WoL frame on the LAN; a Tailscale-only host cannot be reached this way."""
        try:
            target = bytes.fromhex(self.mac.replace(':', '').replace('-', ''))
        except ValueError:
            self.log(f'WAKE | MAC inválida: {self.mac!r}')
            return False
        if len(target) != 6:
            self.log(f'WAKE | MAC inválida: {self.mac!r}')
            return False
        packet = b'\xff' * 6 + target * 16
        sent = False
        for host in dict.fromkeys((self.broadcast, '<broadcast>')):
            try:
                sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
                try:
                    sock.sendto(packet, (host, self.wake_port))
                    sent = True
                finally:
                    sock.close()
            except OSError:
                continue
        return sent

    def wake(self):
        """Send the magic packet first, then poll until the HoreBox answers or the timeout hits."""
        started = time.monotonic()
        sent = self.magic_packet()
        if sent:
            self.log(f'WAKE | pacote mágico enviado para {self.mac or "sem MAC"}')
        else:
            # No MAC to target: only a box already awake can answer.
            if self.ping():
                return True
        while time.monotonic() - started < self.wake_timeout:
            if self.ping():
                self.log(f'WAKE | HoreBox respondeu em {time.monotonic() - started:.1f}s')
                return True
            time.sleep(1)
        self.log(f'WAKE | desistiu após {self.wake_timeout:.0f}s')
        return False

    def retain(self, data):
        """Pass the client's keep-alive through so the model stays loaded while in use.

        Ollama unloads the model this long after the last request, which is what
        frees the HoreBox to suspend; the Anthropic body has no keep_alive field,
        so it is added here rather than sent as a second call.
        """
        try:
            payload = json.loads(data)
            payload['keep_alive'] = self.keep_alive
            return json.dumps(payload, ensure_ascii=False).encode()
        except (ValueError, UnicodeError, TypeError):
            return data

def mapped_body(data):
    obj=json.loads(data)
    need(isinstance(obj,dict),'JSON deve ser objeto.')
    model=obj.get('model')
    need(isinstance(model,str) and model in ALIASES,'ID de modelo não reconhecido pelo adaptador.')
    route,label=ALIASES[model]
    obj['model']=route
    if model in (LOCAL, LEGACY_LOCAL):
        obj['thinking'] = {'type': 'enabled'}
        obj.pop('output_config', None)
        compact_local_context(obj)
    else:
        # HoreClaude's context budget (ported from Horevicht/HoreClaude): clip
        # system + history + tool schemas so a Claude Desktop turn does not
        # ship the full prompt to every provider. Both routes are compacted now;
        # the remote budgets are wider (36k/24k/90k vs 14k/24k/52k).
        compact_remote_context(obj)
    return model,route,label,json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()

class Bridge(http.server.BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*args):pass
    def error_json(self,status,msg):
        try:
            data=json.dumps({'type':'error','error':{'type':'invalid_request_error' if status<500 else 'api_error','message':msg}}).encode()
            self.send_response(status);self.send_header('Content-Type','application/json')
            self.send_header('Content-Length',str(len(data)));self.send_header('Connection','close');self.end_headers()
            self.wfile.write(data);self.wfile.flush()
        except OSError:pass
        self.close_connection=True
    def do_GET(self):
        path=urllib.parse.urlsplit(self.path).path.rstrip('/')
        if path=='/health':return self.health()
        if path=='/ready':return self.ready()
        self.forward()
    def do_POST(self):self.forward()
    def health(self):
        self._json(200,{'ok':True,'status':'ready','bridge':'ready','version':VERSION,'upstream_port':self.server.upstream_port})
    def ready(self):
        ok=False
        try:
            c=http.client.HTTPConnection(self.server.upstream_host,self.server.upstream_port,timeout=2)
            c.request('GET','/health')
            r=c.getresponse();r.read(256);ok=(r.status<500);c.close()
        except (OSError,http.client.HTTPException):ok=False
        self._json(200 if ok else 503,{'ok':ok,'status':'ready' if ok else 'degraded','bridge':'ready','version':VERSION,'upstream':'ready' if ok else 'unavailable','upstream_port':self.server.upstream_port})
    def _json(self,code,obj):
        try:
            data=json.dumps(obj).encode()
            self.send_response(code);self.send_header('Content-Type','application/json')
            self.send_header('Content-Length',str(len(data)));self.send_header('Connection','close');self.end_headers()
            self.wfile.write(data);self.wfile.flush()
        except OSError:pass
        self.close_connection=True
    def forward(self):
        self.close_connection=True
        self.connection.settimeout(60)
        key=self.headers.get('x-api-key','')
        auth=self.headers.get('Authorization','')
        if not key and auth.startswith('Bearer '):key=auth[7:]
        if not hmac.compare_digest(key.encode(),self.server.key.encode()):
            return self.error_json(401,'Credencial inválida.')
        url=urllib.parse.urlsplit(self.path)
        path=url.path.rstrip('/')
        if url.scheme or url.netloc or not ((self.command=='GET' and path=='/v1/models') or (self.command=='POST' and path in ('/v1/messages','/v1/messages/count_tokens'))):
            return self.error_json(404,'Endpoint não implementado pelo adaptador local.')
        if self.headers.get('Transfer-Encoding') or self.headers.get('Content-Encoding','identity').lower()!='identity':
            return self.error_json(400,'Corpo compactado/chunked não suportado.')
        if self.command == "GET":
            return self.catalog()
        data=None;tag=None;route=None;model=None
        headers=headers_without_hop(self.headers.items())
        headers={k:v for k,v in headers.items() if k.lower() not in ('accept-encoding','user-agent','authorization','x-api-key')}
        headers['Accept-Encoding']='identity'
        headers['Connection']='close'
        ua=self.headers.get('User-Agent','')
        if self.command=='POST':
            try:
                n=int(self.headers.get('Content-Length','0'))
                need(0<n<=64*1024*1024,'Tamanho de corpo inválido.')
                data=self.rfile.read(n);need(len(data)==n,'Corpo incompleto.')
                obj=json.loads(data)
                if path.endswith('/count_tokens') and not obj.get('model'):
                    obj['model']=CANON[2][0]
                model,route,label,data=mapped_body(json.dumps(obj))
            except (Stop,ValueError,UnicodeError,OSError):
                return self.error_json(400,'Corpo ou ID de modelo não suportado; nenhuma inferência encaminhada.')
            tag=uuid.uuid4().hex[:12]
            # Não mudar a identificação do agente; acrescentar marcador rastreável.
            ua=ua[:190]+' HoreBridge/'+label+'/'+tag
            print(f'{now()} | {tag} | {path} | {model} => {route}',flush=True)
        diagnose = tag is not None and path == '/v1/messages'
        if diagnose:
            import time
            started = time.monotonic()
            payload = json.loads(data)
            system = json.dumps(payload.get('system', ''), ensure_ascii=False)
            messages = payload.get('messages') or []
            tools = payload.get('tools') or []
            marker_text = (system + json.dumps(messages[:1], ensure_ascii=False)).casefold()
            patterns = {
                'titulo': ('conversation title', 'chat title', 'session title',
                           'generate a title', 'generate a short title', 'title for this'),
                'resumo': ('summarize the conversation', 'conversation summary'),
                'classificacao': ('classify the request', 'classify the user'),
            }
            markers = ','.join(name for name, words in patterns.items()
                               if any(word in marker_text for word in words)) or 'nenhum'
            thinking = payload.get('thinking')
            thinking_mode = thinking.get('type') if isinstance(thinking, dict) else None
            if thinking_mode not in ('enabled', 'disabled', 'adaptive'):
                thinking_mode = 'ausente'
            print(f'{now()} | {tag} | DIAG IN | bytes={len(data)} | sistema={len(system.encode())} '
                  f'| mensagens={len(messages)} | ferramentas={len(tools)} '
                  f'| max_tokens={payload.get("max_tokens") if isinstance(payload.get("max_tokens"), int) else None} '
                  f'| thinking={thinking_mode} | marcadores={markers}', flush=True)
        headers['User-Agent']=ua or 'HoreBridge'
        local = model in (LOCAL, LEGACY_LOCAL)
        power = self.server.power
        if local and path.endswith('/count_tokens'):
            return self.error_json(404, 'Contagem de tokens indisponível na rota HoreOLLAMA.')
        if local:
            headers = {'Content-Type': 'application/json', 'anthropic-version': '2023-06-01',
                       'Accept-Encoding': 'identity', 'Connection': 'close'}
            if power and not power.wake():
                return self.error_json(503, 'O HoreBox não acordou; confira o wake-on-LAN e o Tailscale.')
            data = power.retain(data) if power else data
            conn = http.client.HTTPConnection(OLLAMA_HOST, OLLAMA_PORT, timeout=5)
        else:
            if not self.server.upstream_key:
                return self.error_json(503, 'Abra Configurar HoreRoute e informe a chave do FreeLLMAPI.')
            headers['x-api-key']=self.server.upstream_key
            conn = http.client.HTTPConnection(self.server.upstream_host, self.server.upstream_port, timeout=600)
        stop=threading.Event()
        def monitor():
            while not stop.wait(.3):
                try:
                    readable,_,_=select.select([self.connection],[],[],0)
                    if readable and self.connection.recv(1,socket.MSG_PEEK)==b'':
                        s=conn.sock
                        if s:s.shutdown(socket.SHUT_RDWR)
                        return
                except OSError:return
        sent=False
        try:
            if local:
                conn.connect()
                conn.sock.settimeout(600)
            conn.request(self.command, path, body=data, headers=headers)
            threading.Thread(target=monitor,daemon=True).start()
            res=conn.getresponse()
            out=headers_without_hop(res.getheaders())
            self.send_response(res.status)
            for k,v in out.items():
                if k.lower() not in ('server','date'):self.send_header(k,v)
            self.send_header('Connection','close')
            self.end_headers();sent=True
            first = None
            usage = {}
            pending = b''
            is_sse = 'text/event-stream' in (res.getheader('Content-Type') or '')
            while True:
                chunk=res.read1(65536)
                if not chunk:break
                self.wfile.write(chunk);self.wfile.flush()
                if diagnose:
                    if first is None:
                        first = time.monotonic() - started
                    if is_sse:
                        lines = (pending + chunk).split(b'\n')
                        pending = lines.pop()
                        if len(pending) > 65536:
                            pending = b''
                        for line in lines:
                            if not line.startswith(b'data:'):
                                continue
                            try:
                                event = json.loads(line[5:])
                            except (ValueError, UnicodeError):
                                continue
                            if not isinstance(event, dict):
                                continue
                            message = event.get('message') or {}
                            reported = event.get('usage') or (
                                message.get('usage') if isinstance(message, dict) else None
                            )
                            if isinstance(reported, dict):
                                for key in ('input_tokens', 'output_tokens',
                                            'cache_read_input_tokens'):
                                    value = reported.get(key)
                                    if isinstance(value, int):
                                        usage[key] = value
            if diagnose:
                total = time.monotonic() - started
                print(f'{now()} | {tag} | DIAG OUT | primeiro_corpo={first} | total={total:.2f}s '
                      f'| tokens={usage}', flush=True)
            if tag:print(f'{now()} | {tag} | HTTP {res.status} | transporte encerrado',flush=True)
        except (OSError,http.client.HTTPException,ValueError,Stop) as e:
            if tag:print(f'{now()} | {tag} | transporte interrompido | {type(e).__name__}',flush=True)
            if not sent:
                target = 'Ollama no HoreBox' if local else 'FreeLLMAPI local'
                self.error_json(502, f'Falha de comunicação com {target}.')
        finally:
            stop.set();conn.close()


    def catalog(self):
        if self.headers.get('anthropic-version'):
            entries = [
                dict(id=model, type='model', display_name=label,
                     created_at='2026-12-27T00:00:00Z',
                     anthropic_family_tier=tier, is_family_default=True)
                for model, _, label, tier in CANON
            ]
            entries.append(dict(id=LOCAL, type='model', display_name=LOCAL_LABEL,
                                created_at='2026-12-27T00:00:00Z'))
            result = dict(data=entries, has_more=False, first_id=entries[0]['id'], last_id=LOCAL)
        else:
            ids = [model for model, _, _, _ in CANON] + [LOCAL]
            result = dict(object='list', data=[dict(id=model, object='model', owned_by='horeroute') for model in ids])
        payload = json.dumps(result).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.send_header('Connection', 'close')
        self.end_headers()
        self.wfile.write(payload)



def write_profile(profile, path):
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', prefix='.HoreRoute-',
                                         dir=path.parent, delete=False) as stream:
            temporary = pathlib.Path(stream.name)
            json.dump(profile, stream, ensure_ascii=False, indent=2)
            stream.write('\n')
        temporary.replace(path)
        return path
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description='HoreRoute: encaminha os três slots do Claude para as cadeias locais.')
    parser.add_argument('exportacao', type=pathlib.Path)
    parser.add_argument('--service', action='store_true')
    args = parser.parse_args()
    conf = json.loads(args.exportacao.expanduser().read_text(encoding='utf-8-sig'))
    inference = conf['inference']
    need(conf['$schemaVersion'] == 2 and inference['provider'] == 'gateway', 'Use a exportação 3P do Claude Desktop.')
    need(inference['baseUrl'].rstrip('/') in ('http://127.0.0.1:31415','http://localhost:31415','http://127.0.0.1:31416'), 'A exportação deve apontar para o gateway local.')
    credential = inference['credential']
    key = credential['apiKey']
    need(credential['kind']=='static' and credential['authScheme']=='x-api-key' and isinstance(key,str) and key.strip(), 'Credencial local ausente ou incompatível.')
    models = conf['models']['list']
    tiers = [m.get('anthropicFamilyTier') for m in models if m.get('name') not in (LOCAL, LEGACY_LOCAL)]
    need(len(tiers) == 3 and set(tiers) == {r[3] for r in CANON},
         'Esperados os níveis Opus, Sonnet e Haiku, com HoreOLLAMA opcional.')
    with http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Bridge) as server:
        server.key=key
        keyfile = args.exportacao.expanduser().parent.parent / 'freellm.key'
        server.upstream_key = (keyfile.read_text().strip() if keyfile.is_file() else '') if args.service else key
        server.upstream_port=UPSTREAM
        server.upstream_host=UPSTREAM_HOST
        # HorePower = o "HoreWOL": acorda o HoreBox (magic packet) antes de
        # encaminhar qualquer requisicao HoreOLLAMA. Antes so era criado quando
        # HOREROUTE_OLLAMA_HOST nao era local; agora basta ter uma MAC
        # configurada (o host pode ser LAN, Tailscale ou 127.0.0.1).
        has_remote_ollama = OLLAMA_HOST not in ('127.0.0.1', 'localhost')
        server.power = HorePower(OLLAMA_HOST) if (has_remote_ollama or WAKE_MAC) else None
        if server.power is None:
            print(f'{now()} | WAKE | desligado: HOREROUTE_OLLAMA_HOST={OLLAMA_HOST!r} e HOREROUTE_WAKE_MAC vazia — HoreOLLAMA vai direto para o Ollama local', flush=True)
        else:
            print(f'{now()} | WAKE | ligado: alvo={OLLAMA_HOST}:{OLLAMA_PORT} mac={WAKE_MAC or "nenhuma"} broadcast={WAKE_BROADCAST}:{WAKE_PORT}', flush=True)
        inference['baseUrl']=f'http://127.0.0.1:{PORT}/'
        for mid,route,label,tier in CANON:
            model=next(m for m in models if m.get('anthropicFamilyTier')==tier)
            model.update(name=mid, labelOverride=label, behavesAs=mid, maxEffort='max', isFamilyDefault=True)
        models[:] = [m for m in models if m.get('name') not in (LOCAL, LEGACY_LOCAL)]
        models.append(dict(name=LOCAL, labelOverride=LOCAL_LABEL, behavesAs=LOCAL))
        conf['models']['discoveryEnabled']=False
        if not args.service:
            profile_path = pathlib.Path.home() / 'Downloads' / 'HoreRoute.json'
            profile_path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            write_profile(conf, profile_path)
            print(now(), 'IMPORTAR NO CLAUDE:', profile_path, flush=True)
        print(now(), 'HoreRoute ativo.',flush=True)
        server.serve_forever()

if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('HoreRoute encerrado.')
    except (Stop,OSError,ValueError,KeyError,TypeError,http.client.HTTPException) as error:
        print('ABORTADO:', str(error) if isinstance(error,Stop) else type(error).__name__)
        raise SystemExit(1)
