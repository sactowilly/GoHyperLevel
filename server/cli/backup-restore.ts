/**
 * Restores an off-site backup (docs/backups.md):
 *
 *   npm run backup:restore -- --list                         # snapshots in the bucket, newest first
 *   npm run backup:restore -- latest                         # newest snapshot → <data>/restore-<stamp>/pghl.db, checked
 *   npm run backup:restore -- 2026-10-10T14-00-00Z --files   # that snapshot with all upload folders
 *   npm run backup:restore -- ./pghl-….db.gz.enc --to /srv/restore   # a downloaded, encrypted file
 *
 * In Docker: docker compose run --rm gohigh node dist-server/server/cli/backup-restore.js latest --files
 * Needs PGHL_BACKUP_KEY (and the PGHL_BACKUP_S3_* settings for the bucket). It never touches the running database: the result
 * lands in a folder of its own, checked with SQLite's integrity_check and the row counts of the manifest; the output says how to
 * switch over. Exit code 1 when the check fails.
 */
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { backupKeys, decryptFile, readHeader } from '../services/backup-crypto.js';
import { listSnapshots, offsiteConfig, restoreSnapshot, verifyDb } from '../services/backup-offsite.js';
import { stampOf } from '../services/backup-retention.js';
import { S3Client } from '../services/s3-lite.js';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
};
const target = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--to');
const dataDir = resolve(process.env.PGHL_DATA_DIR ?? './data');

function fail(msg: string): never {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

async function main() {
  const c = offsiteConfig();
  if (flag('--list')) {
    if (!c.config) fail(c.error ?? 'Off-site backup is not configured (PGHL_BACKUP_S3_* and PGHL_BACKUP_KEY)');
    const list = await listSnapshots(new S3Client(c.config.s3), c.config);
    if (!list.length) console.log('No backups in the bucket.');
    for (const s of list) console.log(`${s.stamp}  ${(s.size / 1024 / 1024).toFixed(1)} MB`);
    return;
  }
  if (!target) fail('What should be restored? Use latest, a timestamp (--list shows them), or a .enc file.');

  // A local encrypted file (downloaded from the bucket by hand): only the database.
  if (existsSync(target)) {
    const head = await readHeader(target);
    if (!head.ok) fail(`${target} is not an encrypted HyperLevel backup`);
    const dir = resolve(value('--to') ?? join(dataDir, `restore-${stampOf(new Date())}`));
    mkdirSync(dir, { recursive: true });
    const dbFile = join(dir, 'pghl.db');
    rmSync(dbFile, { force: true });
    await decryptFile(target, dbFile, backupKeys());
    const v = verifyDb(dbFile);
    report({ dir, dbFile, integrity: v.integrity, rows: v.rows, problems: v.integrity === 'ok' ? [] : [`integrity_check: ${v.integrity}`] });
    return;
  }

  if (!c.config) fail(c.error ?? 'Off-site backup is not configured (PGHL_BACKUP_S3_* and PGHL_BACKUP_KEY)');
  const stamp = target === 'latest' ? undefined : target;
  if (stamp && !/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/.test(stamp)) fail(`Unknown timestamp ${stamp}; expected 2026-10-10T14-00-00Z (--list shows all timestamps)`);
  const dir = resolve(value('--to') ?? join(dataDir, `restore-${stamp ?? 'latest'}`));
  console.log(`Restoring ${stamp ?? 'the latest backup'} to ${dir}${flag('--files') ? ' (including files)' : ''} …`);
  const r = await restoreSnapshot(c.config, { stamp, dir, files: flag('--files') });
  console.log(`Backup ${r.stamp}: ${r.files} files in manifest${flag('--files') ? `, ${r.filesChecked} restored` : ''}`);
  report({ dir, dbFile: r.dbFile, integrity: r.integrity, rows: r.rows, problems: r.problems });
}

function report(r: { dir: string; dbFile: string; integrity: string; rows: Record<string, number>; problems: string[] }) {
  console.log(`integrity_check: ${r.integrity}`);
  console.log(`Rows: ${Object.entries(r.rows).map(([t, n]) => `${t} ${n}`).join(', ')}`);
  if (r.problems.length) {
    console.error(`\nProblems:\n  ${r.problems.slice(0, 30).join('\n  ')}`);
    process.exit(1);
  }
  console.log(`\nVerified and ready: ${r.dbFile}
Switch over (docs/backups.md#restore):
  1. Stop the app (docker compose stop gohigh).
  2. Keep the old database aside by renaming pghl.db, pghl.db-wal, and pghl.db-shm in the data directory.
  3. Place ${r.dbFile} in the data directory as pghl.db${existsSync(join(r.dir, 'uploads')) ? `, and place the folders from ${r.dir} next to it` : ''} (or set PGHL_DATA_DIR to ${r.dir}).
  4. If this is a new server, restore data/secret and data/data.key from your separate backup.
  5. Start the app and check /healthz.`);
}

main().catch((e) => fail((e as Error).message));
