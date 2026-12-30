#!/usr/bin/env python3
"""Testes do HoreClaude Supervisor — simulados (mockados) + smoke real.
Roda: python3 test_supervisor.py
"""
import json, subprocess, sys, tempfile, os
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import supervisor as sup


def fake_run(cmd, timeout=5):
    """Simula comandos do sistema (sem tocar no ambiente real)."""
    c = " ".join(cmd) if isinstance(cmd, list) else cmd
    if cmd and cmd[0].endswith("/Tailscale") and "ip" in cmd:
        return (0, "100.118.102.1", "")
    if cmd[0] == "ifconfig":
        return (0, "utun4: flags\n\tinet 100.118.102.1 --> 100.118.102.1 netmask 0xffffffff\n", "")
    if cmd[0] == "pgrep":
        return (0, "55247", "")
    if cmd[0] == "lsof":
        return (0, "COMMAND PID …\nHoreClaud 55247 … TCP 100.118.102.1:18766 (LISTEN)", "")
    return (1, "", "")


def check(name, cond):
    print(("PASS" if cond else "FAIL"), name)
    return cond


ok = True
with tempfile.TemporaryDirectory() as td:
    mac = os.path.join(td, "mac.json")
    with open(mac, "w") as f:
        json.dump({"IP": "100.118.102.1", "Host": "100.118.102.1:18766"}, f)
    with patch.object(sup, "MAC_JSON", mac), patch.object(sup, "run", fake_run):
        d = sup.assess()
        ok &= check("healthy: estado healthy", d["state"] == "healthy" and not d["issues"])
        ok &= check("healthy: listener_ip correto", d["listener_ip"] == "100.118.102.1")

    # mac.json stale (IP antigo) + listener saudável -> degraded, não crítico
    with open(mac, "w") as f:
        json.dump({"IP": "100.102.23.16", "Host": "100.102.23.16:18766"}, f)
    with patch.object(sup, "MAC_JSON", mac), patch.object(sup, "run", fake_run):
        d = sup.assess()
        ok &= check("stale mac.json: degraded, não crítico", d["state"] == "degraded" and "mac_json_ip_stale" in d["issues"])

    # processo vivo sem listener (o bug original) -> critical
    def fake_run_dead_listener(cmd, timeout=5):
        if cmd[0] == "lsof":
            return (1, "", "")  # nenhum listener
        return fake_run(cmd, timeout)
    with patch.object(sup, "MAC_JSON", mac), patch.object(sup, "run", fake_run_dead_listener):
        d = sup.assess()
        ok &= check("processo vivo sem listener: critical", d["state"] == "critical" and "process_alive_no_listener" in d["issues"])

    # Tailscale sem IP (CLI falha) -> critical
    def fake_run_no_ts(cmd, timeout=5):
        if cmd and cmd[0].endswith("/Tailscale") and "ip" in cmd:
            return (1, "", "not connected")
        return fake_run(cmd, timeout)
    # CLI do Tailscale caiu mas utun saudável -> healthy via fallback (interface é primária)
    with open(mac, "w") as f:
        json.dump({"IP": "100.118.102.1", "Host": "100.118.102.1:18766"}, f)
    with patch.object(sup, "MAC_JSON", mac), patch.object(sup, "run", fake_run_no_ts):
        d = sup.assess()
        ok &= check("CLI caiu + utun saudável: healthy (fallback)", d["state"] == "healthy" and d["tailscale_ip"] == "100.118.102.1")

    # Tailscale totalmente fora (CLI E utun) + listener vivo -> degraded
    def fake_run_no_utun(cmd, timeout=5):
        if cmd[0] == "ifconfig":
            return (0, "en0: flags\n\tinet 192.168.0.88 netmask 0xffffff00\n", "")
        return fake_run_no_ts(cmd, timeout)
    with patch.object(sup, "MAC_JSON", mac), patch.object(sup, "run", fake_run_no_utun):
        d = sup.assess()
        ok &= check("sem CLI e sem utun + listener: degraded", d["state"] == "degraded" and "no_tailscale_address" in d["issues"])

    # Tailscale totalmente fora + sem listener -> crítico
    def fake_run_total_dead(cmd, timeout=5):
        if cmd[0] == "lsof":
            return (1, "", "")
        return fake_run_no_utun(cmd, timeout)
    with patch.object(sup, "MAC_JSON", mac), patch.object(sup, "run", fake_run_total_dead):
        d = sup.assess()
        ok &= check("sem Tailscale + sem listener: critical", d["state"] == "critical" and "process_alive_no_listener" in d["issues"])

    # recover dry-run não executa launchctl de verdade
    rc = sup.recover(dry_run=True)
    ok &= check("recover dry-run retorna True sem executar", rc is True)

print("\nRESULTADO:", "TODOS PASSARAM" if ok else "FALHAS PRESENTES")
sys.exit(0 if ok else 1)
