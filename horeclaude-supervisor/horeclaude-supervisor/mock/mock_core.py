#!/usr/bin/env python3
"""Mock do HoreClaudeCore: abre um listener TCP e o fecha por dentro sem sair.
Reproduz o bug original (processo vivo, sem socket). Escuta em 127.0.0.1:18799
(porta de teste, NUNCA a 18766 real) para não colidir com o Core."""
import socket, sys, time, os

PORT = int(os.environ.get("MOCK_PORT", "18799"))
DROP_AFTER = int(os.environ.get("MOCK_DROP_AFTER", "5"))  # segundos até "cair" o listener

def main():
    print(f"[mock_core] iniciando listener em 127.0.0.1:{PORT}", flush=True)
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", PORT))
    srv.listen(5)
    print(f"[mock_core] LISTEN em 127.0.0.1:{PORT} (pid {os.getpid()})", flush=True)
    t0 = time.time()
    while True:
        if time.time() - t0 >= DROP_AFTER:
            srv.close()
            print(f"[mock_core] LISTENCER FECHADO por dentro (pid {os.getpid()}) — processo continua vivo, sem socket", flush=True)
            # simula o bug: processo dorme, sem listener
            while True:
                time.sleep(5)
        try:
            conn, _ = srv.accept()
            conn.close()
        except OSError:
            break

if __name__ == "__main__":
    main()
