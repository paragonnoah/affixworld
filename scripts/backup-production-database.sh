#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
BACKUP_DIR="${AFFIX_BACKUP_DIR:-$PWD/backups}"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="$BACKUP_DIR/affix-$STAMP.sql.gz"
DATABASE_URL_VALUE="${DATABASE_URL:?DATABASE_URL must be set}"
/opt/alt/alt-nodejs22/root/usr/bin/node - "$DATABASE_URL_VALUE" "$TARGET" <<'NODE'
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const zlib = require("node:zlib");
const { pipeline } = require("node:stream/promises");
const url = new URL(process.argv[2]);
const target = process.argv[3];
const dump = spawn("mysqldump", ["--single-transaction", "--quick", "--no-tablespaces", "--routines", "--triggers", "-h", url.hostname, "-P", url.port || "3306", "-u", decodeURIComponent(url.username), decodeURIComponent(url.pathname.slice(1))], { env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) }, stdio: ["ignore", "pipe", "inherit"] });
(async () => {
  const closed = new Promise((resolve, reject) => dump.on("close", code => code === 0 ? resolve() : reject(new Error(`mysqldump exited ${code}`))));
  await Promise.all([pipeline(dump.stdout, zlib.createGzip({ level: 9 }), fs.createWriteStream(target)), closed]);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
NODE
test -s "$TARGET"
find "$BACKUP_DIR" -type f -name 'affix-*.sql.gz' -mtime +30 -delete
echo "$TARGET"
