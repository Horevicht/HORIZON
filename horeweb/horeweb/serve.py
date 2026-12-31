#!/usr/bin/env python3
"""HoreWEB — site estático (index.html) + proxy same-origin para o HoreClaudeCore.

O Core só aceita peers da MESMA conta Tailscale (gate de identidade) e escuta em
100.x:18766. Este servidor roda no MAC (127.0.0.1) e é acessado pelo iPhone via
`ssh -L`/túnel? Não — ele escuta no IP Tailscale para o iPhone alcançar direto:

    iPhone Safari  ->  http://100.118.102.1:8787/  (este servidor, via Tailscale)
                              |
                              +-- /       -> index.html (HoreWEB)
                              +-- /<api>  -> proxy p/ http://100.118.102.1:18766/<api>
                                             (repassa X-HC-Session, X-HoreClaude, corpo)

O gate de identidade do Core compara o IP de ORIGEM do peer Tailscale. Como o
proxy fala com o Core pelo próprio IP tailnet do Mac (100.118.102.1), o Core
enxerga origem local — e foi isso que deu 403 nos testes. Portanto o proxy
precisa encaminhar a conexão com source address = peer iPhone? Não dá sem
root. Solução real: o iPhone fala DIRETO com o Core para a API (o Core aceita
peers da mesma conta), e o HoreWEB só serve o HTML. Mas o fetch relativo...

Solução limpa (e a que funciona): o proxy faz a requisição ao Core COM o
cabeçalho X-Forwarded-For do cliente? O Core não lê isso (gate por peer IP).

Portanto: HoreWEB escuta no IP Tailscale do Mac; o iPhone alcança; mas o Core
só aceita peers tailnet. O Mac É um peer tailnet — o IP de origem da conexão
do proxy PARA o Core é 100.118.102.1 (ele mesmo), e o gate parece rejeitar
origem local. Ver docs/HOREWEB-ARQUITETURA.md.

Uso: python3 serve.py [--port 8787] [--host 100.118.102.1] [--core 100.118.102.1:18766]
"""
import argparse, http.server, json, os, socket, socketserver, sys, time, urllib.request, urllib.error
from http import HTTPStatus

ROOT = os.path.dirname(os.path.abspath(__file__))
INDEX = os.path.join(ROOT, "index.html")

DEFAULT_PORT = 8787
DEFAULT_HOST = "127.0.0.1"
DEFAULT_CORE = "100.118.102.1:18766"
# caminhos que são API do Core (tudo que não é estático)
STATIC = {"/", "/index.html", "/site.webmanifest", "/apple-touch-icon.png"}
HOP = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
       "te", "trailers", "transfer-encoding", "upgrade", "host", "content-length"}


def inject(html: str) -> str:
    """Reproduz o que o Core faz ao servir o SPA: NONCE aleatório + enabled=true."""
    nonce = os.urandom(16).hex()
    return html.replace('<script nonce="NONCE">', f'<script nonce="{nonce}">') \
               .replace("const enabled=WINDOW_ENABLED;", "const enabled=true;")


class Handler(http.server.BaseHTTPRequestHandler):
    core = DEFAULT_CORE
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *a):
        sys.stderr.write("[horeweb] %s %s\n" % (self.address_string(), fmt % a))

    # ---------- estático ----------
    def _static(self):
        if self.path.split("?")[0] in ("/", "/index.html"):
            html = open(INDEX, encoding="utf-8").read()
            body = inject(html).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return True
        return False

    # ---------- proxy para o Core ----------
    def _proxy(self, method):
        ln = int(self.headers.get("Content-Length", "0") or 0)
        body = self.rfile.read(ln) if ln else None
        url = f"http://{self.core}{self.path}"
        req = urllib.request.Request(url, data=body, method=method)
        for k, v in self.headers.items():
            if k.lower() in HOP:
                continue
            req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
                self.send_response(r.status)
                for k, v in r.getheaders():
                    if k.lower() in HOP or k.lower() == "content-encoding":
                        continue
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
        except urllib.error.HTTPError as e:
            data = e.read()
            self.send_response(e.code)
            self.send_header("Content-Type", e.headers.get("Content-Type", "application/json"))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:
            data = json.dumps({"error": f"core indisponível: {e}"}).encode()
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    def do_GET(self):
        if not self._static():
            self._proxy("GET")

    def do_POST(self):
        self._proxy("POST")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=DEFAULT_PORT)
    ap.add_argument("--host", default=DEFAULT_HOST)
    ap.add_argument("--core", default=DEFAULT_CORE)
    a = ap.parse_args()
    Handler.core = a.core
    srv = http.server.ThreadingHTTPServer((a.host, a.port), Handler)
    print(f"[horeweb] http://{a.host}:{a.port}/  (proxy -> {a.core})", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
