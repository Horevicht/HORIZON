"""Configure only the signed-in user's HoreRoute instance."""
import argparse
import getpass
import http.client
import json
import os
from pathlib import Path
import plistlib
import re
import secrets
import subprocess
import tempfile
import time

LABEL = 'local.horeroute.slots'
BASE = Path(__file__).resolve().parent


def save(path, data, backup=True):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if path.is_symlink():
        raise ValueError(f'Link simbólico inesperado em {path}')
    if path.exists():
        previous = path.read_bytes()
        if previous == data:
            path.chmod(0o600)
            return
        if backup:
            save(path.with_name(f'{path.name}.backup-{time.time_ns()}'), previous, False)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
        f.write(data)
    try:
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def configure(home, key='', host='', base=BASE):
    if key and (not key.isascii() or not key.isprintable() or ' ' in key):
        raise ValueError('Confira a chave unificada do FreeLLMAPI.')
    if host and not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}', host):
        raise ValueError('Use só o IPv4 ou nome da máquina, sem http://, porta ou barra.')
    folder = home / 'Library/Application Support/HoreRoute'
    profile = folder / 'Perfis/HoreRoute.json'
    agent = home / 'Library/LaunchAgents' / (LABEL + '.plist')
    secret = folder / 'freellm.key'
    config = json.loads((base / 'HoreRoute-profile.template.json').read_bytes())
    local = secrets.token_hex(32)
    if profile.is_file():
        previous = json.loads(profile.read_bytes())['inference']['credential']['apiKey']
        if isinstance(previous, str) and previous.strip() and previous != '__API_KEY__' and previous != key:
            local = previous
    config['inference']['credential']['apiKey'] = local
    plist = plistlib.loads((base / (LABEL + '.template.plist')).read_bytes())
    if not host:
        for old in (agent, folder / agent.name):
            if old.is_file():
                host = plistlib.loads(old.read_bytes()).get('EnvironmentVariables', {}).get('HOREROUTE_OLLAMA_HOST')
                if host:
                    break
    plist['EnvironmentVariables']['HOREROUTE_OLLAMA_HOST'] = host or '127.0.0.1'
    plist['ProgramArguments'] = [str(base / 'hore-route-python'), str(base / 'HoreRoute-Slots.py'),
                                 str(profile), '--service']
    plist['StandardOutPath'] = plist['StandardErrorPath'] = str(folder / 'gateway.log')
    save(profile, (json.dumps(config, ensure_ascii=False, indent=2) + '\n').encode())
    if key:
        save(secret, key.encode(), False)
    save(agent, plistlib.dumps(plist))
    return profile, agent, local


def restart(agent, local):
    domain = f'gui/{os.getuid()}'
    ctl = '/bin/launchctl'
    subprocess.run([ctl, 'bootout', f'{domain}/{LABEL}'], capture_output=True)
    subprocess.run([ctl, 'bootstrap', domain, str(agent)], check=True)
    for _ in range(30):
        client = http.client.HTTPConnection('127.0.0.1', 31416, timeout=1)
        try:
            client.request('GET', '/v1/models', headers={'x-api-key': local})
            res = client.getresponse()
            if res.status == 200 and len(json.loads(res.read())['data']) == 4:
                return
        except (OSError, http.client.HTTPException):
            pass
        finally:
            client.close()
        time.sleep(.25)
    raise RuntimeError('O serviço não respondeu. Verifique a porta 31416 e o gateway.log.')


def main():
    if os.getuid() == 0:
        raise SystemExit('Abra Configurar HoreRoute na conta do Mac, sem sudo.')
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--install', action='store_true')
    mode.add_argument('--configure', action='store_true')
    args = parser.parse_args()
    key = host = ''
    if args.configure:
        print('HoreRoute • Enter pula uma etapa e mantém o valor anterior.')
        print('1. FreeLLMAPI • Cole a Unified API Key. A chave fica invisível enquanto você digita.')
        key = getpass.getpass('Chave (Enter para pular): ').strip()
        print('2. Ollama • Pule para usar só o FreeLLMAPI ou manter o endereço atual.')
        host = input('Nome ou IPv4 do HoreBox (127.0.0.1 para este Mac): ').strip()
    profile, agent, local = configure(Path.home(), key, host)
    restart(agent, local)
    print('HoreRoute ativo. As quatro opções estão disponíveis no catálogo local.')
    if args.configure:
        print('3. Importe no Claude o arquivo selecionado no Finder. Guarde esse arquivo em segredo.')
        print(profile)
        subprocess.run(['/usr/bin/open', '-R', str(profile)], check=True)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        raise SystemExit(f'Falha ao configurar HoreRoute. Consulte o guia de diagnóstico. Detalhe: {exc}')
