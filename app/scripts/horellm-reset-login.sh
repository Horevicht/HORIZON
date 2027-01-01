#!/usr/bin/env bash
# HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
# código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
# Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
# HoreLLM — "hardware reset" do login do painel.
#
# Volta o acesso do dashboard ao padrão de fábrica (usuário HoreUser, senha
# HorePwd) e derruba todas as sessões. É o equivalente ao botão de reset de um
# roteador. Rode no computador onde o HoreLLM está instalado.
#
# Uso:
#   bash scripts/horellm-reset-login.sh
#
# O reset acontece no boot do servidor (antes de abrir a porta): o script sobe
# o servidor com HORERESET=1, espera a linha "[HoreLLM] HORERESET=1" no log e
# encerra o processo. Se um servidor já estiver rodando na mesma porta, o
# processo do reset sai sozinho por EADDRINUSE — o reset já foi aplicado, mas
# as sessões do servidor antigo continuam até ele ser reiniciado: reinicie-o
# depois do script.
#
# NÃO altera suas chaves de provedor, modelos, cotas nem configurações.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -f "server/dist/index.js" ]; then
  echo "[HoreLLM] build do servidor não encontrado; rodando npm run build -w server ..."
  npm run build -w server
fi

LOG="$(mktemp "${TMPDIR:-/tmp}/horellm-reset.XXXXXX")"
echo "[HoreLLM] Aplicando reset de login..."
HORERESET=1 node server/dist/index.js >"$LOG" 2>&1 &
PID=$!

ok=0
for _ in $(seq 1 60); do
  if grep -q "\[HoreLLM\] HORERESET=1" "$LOG" 2>/dev/null; then
    ok=1
    break
  fi
  if ! kill -0 "$PID" 2>/dev/null; then
    break
  fi
  sleep 0.5
done

kill "$PID" 2>/dev/null || true
wait "$PID" 2>/dev/null || true

if [ "$ok" = 1 ]; then
  echo "[HoreLLM] Reset aplicado. Entre no painel com:"
  echo "  Usuário: HoreUser"
  echo "  Senha:   HorePwd"
  echo "Troque a senha depois de entrar. Se havia um servidor rodando, reinicie-o agora."
else
  echo "[HoreLLM] Não foi possível confirmar o reset. Saída do servidor:" >&2
  cat "$LOG" >&2
  rm -f "$LOG"
  exit 1
fi
rm -f "$LOG"
