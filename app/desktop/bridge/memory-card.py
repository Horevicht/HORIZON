#!/usr/bin/env python3
# HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
# código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
# Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
"""HORIZON memory card — exporta/importa toda a configuração do FreeLLMAPI/HoreBRIDGES.

O que é o card: um ZIP (600) com
  card.json      — manifest + cartucho do Claude (perfil do HoreRoute que o Claude Desktop importa)
  router.sql     — dump lógico (linhas das tabelas de config) com chaves em AES-GCM
                   sob a encryption-key DE DESTINO (o import re-criptografa)
  SAVE.md        — o que é isto, e como carregar (analogia do memory card do PS2)

`export`  lê o banco vivo (FreeLLMAPI ou HoreBRIDGES) e grava o card sem nunca
          imprimir chaves. Função `amg`, `export`, `import` e `verify`.
`import`  aplica o card num banco HoreLLM/HoreBRIDGES PARADO: faz backup do
          destino, re-criptografa api_keys com a .encryption-key do destino,
          insere/replace as tabelas de config numa transação, preserva as
          tabelas de estado (sessions/users/requests) do destino.

Por quê existe: os dois apps usam a mesma estrutura (68 migrations) mas
chaves .encryption-key diferentes; o restore nativo recusa dump de chave
estranha (fingerprint). Aqui a chave é re-escrita, não tocada.

Uso:
  python3 memory-card.py export  --db <db> --keyfile <f> --claude-profile <json> --out <zip>
  python3 memory-card.py import  --card <zip> --db <db> --keyfile <f> [--dry-run]
  python3 memory-card.py verify  --card <zip>
"""
from __future__ import annotations

import argparse, base64, hashlib, json, os, shutil, sqlite3, subprocess, sys, time, zipfile
from pathlib import Path

SCHEMA_FORMAT = 1

# Tabelas de CONFIGURAÇÃO que o card carrega (ordem importa pouco com FKs off).
CONFIG_TABLES = [
    "api_keys", "models", "profile_models", "profiles", "fallback_config",
    "settings", "model_overrides", "embedding_models", "media_models",
    "quirks", "quirk_targets", "custom_model_tombstones", "catalog_model_tombstones",
    "provider_quota_state", "key_monthly_usage", "model_monthly_usage",
]
# Tabelas de ESTADO que o import NÃO sobrescreve no destino (sessões/login locais).
KEEP_ON_IMPORT = {"users", "sessions", "url_tokens"}
# Tabelas grandes de telemetria que não vão no card.
SKIP_TABLES = {"requests", "request_attempts", "request_hourly", "rate_limit_usage",
               "rate_limit_cooldowns", "server_logs", "search_requests",
               "decision_requests", "playground_conversations", "migrations",
               "sqlite_sequence", "backups", "provider_quota_observations",
               "cloudflare_neuron_usage"}

NODE_REENCRYPT = r"""
const crypto=require('crypto');
const [srcKey,dstKey,payload]=process.argv.slice(1);
const sk=Buffer.from(srcKey,'hex'), dk=Buffer.from(dstKey,'hex');
const dec=(e,iv,tag)=>{const d=crypto.createDecipheriv('aes-256-gcm',sk,Buffer.from(iv,'hex'),{authTagLength:16});d.setAuthTag(Buffer.from(tag,'hex'));return d.update(e,'hex','utf8')+d.final('utf8');};
const enc=(t)=>{const iv=crypto.randomBytes(16);const c=crypto.createCipheriv('aes-256-gcm',dk,iv);const e=c.update(t,'utf8','hex')+c.final('hex');return {encrypted_key:e,iv:iv.toString('hex'),auth_tag:c.getAuthTag().toString('hex')};};
const out=JSON.parse(payload).map(r=>{
  const o={id:r.id,platform:r.platform,label:r.label,status:r.status,enabled:r.enabled,base_url:r.base_url,
    model_scope_json:r.model_scope_json,monthly_request_cap:r.monthly_request_cap,
    monthly_token_cap:r.monthly_token_cap,daily_request_cap:r.daily_request_cap,
    daily_token_cap:r.daily_token_cap,group_label:r.group_label};
  if(r.encrypted_key) Object.assign(o,enc(dec(r.encrypted_key,r.iv,r.auth_tag)));
  if(r.proxy_encrypted){const pp=dec(r.proxy_encrypted,r.proxy_iv,r.proxy_auth_tag);o.proxy_encrypted=enc(pp);}
  return o;
});
process.stdout.write(JSON.stringify(out));
"""


def die(msg: str) -> None:
    print(f"ABORTADO: {msg}", file=sys.stderr); sys.exit(1)


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def fingerprint(keyfile: Path) -> str:
    """sha256 do VALOR (bytes) da chave, como o server faz."""
    raw = keyfile.read_text().strip()
    return "sha256:" + hashlib.sha256(bytes.fromhex(raw)).hexdigest()[:16]


def load_key(keyfile: Path) -> str:
    k = keyfile.read_text().strip()
    if len(k) != 64:
        die(f"encryption key inesperada em {keyfile} (len {len(k)})")
    return k


def rows_of(conn: sqlite3.Connection, table: str) -> list[dict]:
    conn.row_factory = sqlite3.Row
    return [dict(r) for r in conn.execute(f"SELECT * FROM {table}")]


def tables_of(conn: sqlite3.Connection) -> list[str]:
    return [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]


# ---------------------------------------------------------------- export
def do_export(args) -> None:
    db = Path(args.db).expanduser()
    keyfile = Path(args.keyfile).expanduser()
    if not db.is_file(): die(f"db ausente: {db}")
    if not keyfile.is_file(): die(f"keyfile ausente: {keyfile}")
    key = load_key(keyfile)
    conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    tables = [t for t in tables_of(conn) if t not in SKIP_TABLES]

    data: dict[str, list[dict]] = {}
    for t in tables:
        try:
            data[t] = rows_of(conn, t)
        except Exception as e:
            print(f"  (skip {t}: {e})"); continue

    card = {
        "schema": "horizon/memorycard@1", "format": SCHEMA_FORMAT,
        "created": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "source": {"db": db.name, "keyFingerprint": fingerprint(keyfile), "tables": sorted(data)},
        "counts": {t: len(v) for t, v in data.items()},
        "claude": None,
    }
    if args.claude_profile:
        cp = Path(args.claude_profile).expanduser()
        if cp.is_file():
            card["claude"] = json.loads(cp.read_text(encoding="utf-8-sig"))
            # o cartucho carrega apiKey do gateway local: é segredo, vai só dentro do zip 600.
    out = Path(args.out).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("card.json", json.dumps(card, ensure_ascii=False, indent=2))
        z.writestr("router.json", json.dumps(data, ensure_ascii=False))
        z.writestr("SAVE.md", SAVE_MD)
    os.chmod(tmp, 0o600)
    tmp.replace(out)
    print(f"memory card: {out}  ({out.stat().st_size} bytes, 600)")
    print(f"  tabelas: {len(data)}  chaves: {len(data.get('api_keys', []))}  profiles: {len(data.get('profiles', []))}  models: {len(data.get('models', []))}")
    print(f"  fingerprint da origem: {card['source']['keyFingerprint']}")
    print(f"  sha256: {sha256_file(out)}")


# ---------------------------------------------------------------- import
def do_import(args) -> None:
    card_p = Path(args.card).expanduser()
    db = Path(args.db).expanduser()
    keyfile = Path(args.keyfile).expanduser()
    if not card_p.is_file(): die(f"card ausente: {card_p}")
    if not db.is_file(): die(f"db ausente: {db}")
    if not keyfile.is_file(): die(f"keyfile ausente: {keyfile}")

    with zipfile.ZipFile(card_p) as z:
        card = json.loads(z.read("card.json"))
        data = json.loads(z.read("router.json"))
    if card.get("schema") != "horizon/memorycard@1":
        die(f"schema de card desconhecido: {card.get('schema')}")

    dst_key = load_key(keyfile)
    src_fp = card["source"]["keyFingerprint"]
    dst_fp = fingerprint(keyfile)
    print(f"card: {card_p.name}")
    print(f"  origem fingerprint: {src_fp}")
    print(f"  destino fingerprint: {dst_fp}  -> {'MESMA chave (cópia direta)' if src_fp == dst_fp else 'chave diferente (re-criptografa)'}")

    # 1) re-criptografar api_keys (se necessário)
    keys = data.get("api_keys", [])
    if src_fp != dst_fp and keys:
        need_src_key = args.source_key or None
        if not need_src_key:
            die("origem e destino usam chaves diferentes: passe --source-key <arquivo .encryption-key da origem>")
        src_key = Path(need_src_key).expanduser().read_text().strip()
        r = subprocess.run(["node", "-e", NODE_REENCRYPT, src_key, dst_key, json.dumps(keys)],
                           capture_output=True, text=True, timeout=120)
        if r.returncode != 0:
            die(f"re-criptografar falhou: {r.stderr.strip()[:400]}")
        data["api_keys"] = json.loads(r.stdout)
        print(f"  api_keys re-criptografadas: {len(data['api_keys'])}")

    if args.dry_run:
        print("[dry-run] nada escrito. Tabelas a importar:", ", ".join(sorted(data)))
        return

    # 2) backup do destino
    stamp = time.strftime("%Y%m%d-%H%M%S")
    bak = db.parent / f".{db.name}.pre-card-{stamp}"
    shutil.copy2(db, bak)
    print(f"  backup do destino: {bak.name}")

    # 3) aplicar numa transação
    conn = sqlite3.connect(db)
    conn.execute("PRAGMA foreign_keys = OFF")
    try:
        conn.execute("BEGIN")
        for t in sorted(data):
            if t in KEEP_ON_IMPORT:  # preserva login/sessões locais
                continue
            if t not in tables_of(conn):
                print(f"  (tabela {t} não existe no destino; pulando)"); continue
            cols = [r[1] for r in conn.execute(f"PRAGMA table_info({t})")]
            rows = data[t]
            conn.execute(f"DELETE FROM {t}")
            if rows:
                use = [c for c in cols if c in rows[0]]
                ph = ",".join("?" * len(use))
                conn.executemany(f"INSERT INTO {t} ({','.join(use)}) VALUES ({ph})",
                                 [tuple(r.get(c) for c in use) for r in rows])
            print(f"  {t}: {len(rows)}")
        conn.execute("COMMIT")
    except Exception as e:
        conn.execute("ROLLBACK"); die(f"import falhou (nada mudou): {e}")
    finally:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.close()

    # 4) cartucho do Claude: grava ao lado do card
    if card.get("claude"):
        prof = (Path(args.out_profile).expanduser() if args.out_profile
                else card_p.parent / "HoreRoute.card.json")
        prof.write_text(json.dumps(card["claude"], ensure_ascii=False, indent=2))
        os.chmod(prof, 0o600)
        print(f"  cartucho do Claude: {prof}  (importar no Claude Desktop)")
    print("IMPORTADO.")


# ---------------------------------------------------------------- verify
def do_verify(args) -> None:
    card_p = Path(args.card).expanduser()
    with zipfile.ZipFile(card_p) as z:
        card = json.loads(z.read("card.json"))
        data = json.loads(z.read("router.json"))
        names = z.namelist()
    print(f"card {card_p.name}: schema={card.get('schema')} created={card.get('created')}")
    print("  conteúdo:", ", ".join(names))
    print("  counts:", json.dumps(card.get("counts", {}), ensure_ascii=False))
    print("  claude:", "presente" if card.get("claude") else "ausente")
    print("  fingerprint origem:", card["source"]["keyFingerprint"])
    print("  sha256:", sha256_file(card_p))


SAVE_MD = """# HORIZON memory card

Este arquivo é o "memory card" do HoreBRIDGES: a configuração completa que
faz o Claude Desktop funcionar, sem depender de onde ela nasceu.

## Conteúdo
- `card.json` — manifest (schema, origem, counts) + o cartucho do Claude Desktop.
- `router.json` — todas as tabelas de configuração do roteador: chaves (AES-GCM),
  perfis/rotas (`Default`, `amd`, `nvidia`), modelos habilitados, escopos,
  overrides, fallback, settings do roteador.
- `SAVE.md` — este arquivo.

## Como carregar
1. Feche o app (o banco precisa estar parado).
2. Carregue o card no app (ou rode `memory-card.py import`).
   Se o app destino usa outra `.encryption-key`, informe a chave da origem
   para re-criptografar as chaves de provedor.
3. Importe o cartucho do Claude Kit (`HoreRoute.card.json`) no Claude Desktop.

## Por que o card não é um dump cru
Os apps usam a mesma estrutura, mas cada instalação tem sua `.encryption-key`.
As chaves de provedor são AES-256-GCM com essa chave; importar um dump de
outra instalação sem re-criptografar deixa todas as chaves ilegíveis.
"""


def main() -> None:
    ap = argparse.ArgumentParser(description="HORIZON memory card (export/import/verify)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    e = sub.add_parser("export"); e.add_argument("--db", required=True); e.add_argument("--keyfile", required=True)
    e.add_argument("--claude-profile"); e.add_argument("--out", required=True); e.set_defaults(fn=do_export)

    i = sub.add_parser("import"); i.add_argument("--card", required=True); i.add_argument("--db", required=True)
    i.add_argument("--keyfile", required=True); i.add_argument("--source-key"); i.add_argument("--out-profile")
    i.add_argument("--dry-run", action="store_true"); i.set_defaults(fn=do_import)

    v = sub.add_parser("verify"); v.add_argument("--card", required=True); v.set_defaults(fn=do_verify)

    args = ap.parse_args(); args.fn(args)


if __name__ == "__main__":
    main()