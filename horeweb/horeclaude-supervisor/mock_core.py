#!/usr/bin/env python3
"""Mock do HoreClaudeCore: abre um listener TCP e o fecha por dentro SEM sair.
Reproduz o bug original (processo vivo, sem socket). Escuta em 127.0.0.1:18799."""
import socket, time, os, threading

PORT = int(os.environ.get("MOCK_PORT", "18799"))
DROP_AFTER = float(os.environ.get("MOCK_DROP_AFTER", "4"))

def main():
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", PORT))
    srv.listen(5)
    srv.settimeout(1.0)
    print(f"[mock] LISTEN 127.0.0.1:{PORT} pid {os.getpid()}", flush=True)

    def dropper():
        time.sleep(DROP_AFTER)
        print(f"[mock] fechando listener (pid {os.getpid()})", flush=True)
        try: srv.shutdown(socket.SHUT_RDWR)
        except OSError: pass
        srv.close()
        print("[mock] LISTENER FECHADO — processo vivo, sem socket", flush=True)

    threading.Thread(target=dropper, daemon=True).start()
    while True:
        try:
            conn, _ = srv.accept()
            conn.close()
        except socket.timeout:
            continue
        except OSError:
            continue

if __name__ == "__main__":
    main()
