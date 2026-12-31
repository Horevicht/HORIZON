#!/usr/bin/env python3
"""HoreClaude Supervisor — monitor externo de resiliência do bind do HoreClaudeCore.

Frente D (PHASE 2B): supervisor INDEPENDENTE do Core Go (sem fonte), em workspace
isolado, que detecta "processo vivo sem listener" e inconsistência entre o IP
persistido em mac.json e o IP Tailscale vigente — e só sugere/recupera pelos
canais oficiais (launchctl kickstart), nunca editando binário, plist ou auth.

Uso: python3 supervisor.py [--once] [--json] [--interval SEC] [--dry-run]
Por padrão roda em loop (30s). --once faz uma varredura e sai.
Nunca modifica mac.json, sessions.json, LaunchAgents ou app.asar.
A recuperação (kickstart) só ocorre com --recover e o estado sendo "stale_ip"
ou "no_listener"; qualquer outra coisa é só log.
"""
from __future__ import annotations

import argparse, json, os, subprocess, sys, time, urllib.request
from datetime import datetime, timezone

TS_CLI = "/Applications/Tailscale.app/Contents/MacOS/Tailscale"
PORT = 18766
MAC_JSON = os.path.expanduser("~/Library/Application Support/HoreClaude/mac.json")
CGNAT = ("100.64.0.0", "100.127.255.255")  # 100.64.0.0/10


def log(level: str, msg: str, **kv):
    print(f"[{datetime.now().astimezone().isoformat(timespec='seconds')}] {level:7} {msg} {json.dumps(kv) if kv else ''}", flush=True)


def run(cmd, timeout=5):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return r.returncode, r.stdout.strip(), r.stderr.strip()
    except (FileNotFoundError, subprocess.TimeoutExpired) as e:
        return 127, "", str(e)


def tailscale_ip() -> str | None:
    """IP Tailscale: CLI primeiro; fallback para o endereço utun (launchd
    pode não enxergar o socket da daemon do Tailscale)."""
    rc, out, _ = run([TS_CLI, "ip", "-4"], timeout=5)
    if rc == 0 and out.startswith("100."):
        return out.split()[0]
    return utun_ip()


def utun_ip() -> str | None:
    """IP 100.x encontrado em alguma interface utun* (verificação de dono)."""
    rc, out, _ = run(["ifconfig"])
    if rc != 0:
        return None
    iface, best = None, None
    for line in out.splitlines():
        if line and not line[0] in " \t":
            iface = line.split(":")[0]
        elif "inet 100." in line and iface and iface.startswith("utun"):
            best = line.split()[1]
    return best


def process_running() -> bool:
    rc, out, _ = run(["pgrep", "-f", "HoreClaudeCore --serve"])
    return rc == 0 and bool(out)


def listening_ip() -> str | None:
    """IP efetivo do listener TCP na porta 18766 (lsof)."""
    rc, out, _ = run(["lsof", "-nP", f"-iTCP:{PORT}", "-sTCP:LISTEN"])
    if rc != 0:
        return None
    for line in out.splitlines()[1:]:
        if f":{PORT}" in line and "TCP" in line and "(LISTEN)" in line:
            # ex.: "… TCP 100.118.102.1:18766 (LISTEN)" — endereço é o penúltimo token
            tokens = line.split()
            addr = tokens[-2] if tokens[-1] == "(LISTEN)" else tokens[-1]
            if ":" in addr:
                return addr.rsplit(":", 1)[0]
    return None


def mac_json_ip() -> str | None:
    try:
        return json.load(open(MAC_JSON)).get("IP")
    except Exception:
        return None


def http_probe(ip: str) -> tuple[bool, int | None]:
    """Probe HTTP na rota / — qualquer resposta HTTP (mesmo 403) prova o socket."""
    try:
        req = urllib.request.Request(f"http://{ip}:{PORT}/", method="GET")
        with urllib.request.urlopen(req, timeout=3) as r:
            return True, r.status
    except urllib.error.HTTPError as e:  # 403 = gate de identidade: socket vivo
        return True, e.code
    except Exception:
        return False, None


def assess() -> dict:
    ut_ip = utun_ip()
    ts_ip = tailscale_ip()  # CLI com fallback para utun
    proc = process_running()
    listen = listening_ip()
    stored = mac_json_ip()

    issues = []
    if ts_ip is None and ut_ip is None:
        issues.append("no_tailscale_address")
    if ut_ip is None:
        issues.append("no_utun_ip")
    if ts_ip and ut_ip and ts_ip != ut_ip:
        issues.append("tailscale_ip_not_on_utun")
    if stored and ts_ip and stored != ts_ip:
        issues.append("mac_json_ip_stale")
    if proc and not listen:
        issues.append("process_alive_no_listener")
    if listen and ts_ip and listen != ts_ip:
        issues.append("listener_on_wrong_ip")

    state = "healthy" if not issues else ("degraded" if listen else "critical")
    if issues == ["mac_json_ip_stale"] and listen:
        state = "degraded"  # mac.json atrasado, mas socket ok
    return {
        "state": state,
        "issues": issues,
        "tailscale_ip": ts_ip,
        "utun_ip": ut_ip,
        "process": proc,
        "listener_ip": listen,
        "mac_json_ip": stored,
    }


def recover(dry_run: bool) -> bool:
    """Recuperação oficial: kickstart do LaunchAgent (não edita plist/binário)."""
    if dry_run:
        log("DRYRUN", "kickstart seria executado (dry-run)", action="launchctl kickstart -k gui/501/local.horeclaude.universal")
        return True
    rc, out, err = run(["launchctl", "kickstart", "-k", "gui/501/local.horeclaude.universal"], timeout=10)
    log("INFO" if rc == 0 else "ERROR", "launchctl kickstart", rc=rc, out=out, err=err)
    return rc == 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--interval", type=int, default=30)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--recover", action="store_true", help="permite kickstart quando crítico")
    args = ap.parse_args()

    while True:
        d = assess()
        if args.json:
            print(json.dumps(d))
        else:
            log(d["state"].upper(), "assess", **d)
        if d["state"] == "critical" and args.recover:
            log("WARN", "recuperação automática acionada (crítico)")
            recover(args.dry_run)
        if args.once:
            break
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
