/**
 * Rotates the key that protects stored secrets (SMTP passwords, API/OAuth tokens, 2FA secrets…):
 *
 *   npm run rotate-secret                 # new data key, every sealed value re-sealed (stop the server first)
 *   npm run rotate-secret -- --dry-run    # only count what would be re-sealed
 *   npm run rotate-secret -- --signing    # also a new signing secret (old unsubscribe/survey/tracking links break)
 *
 * In Docker: docker compose run --rm crm node dist-server/server/cli/rotate-secret.js
 * With PGHL_DATA_KEY in the environment nothing is written: the new key is printed for you to set.
 */
import { loadConfig } from '../config.js';
import { rotateDataKey, rotateSigningSecret } from '../services/key-rotation.js';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const signing = args.includes('--signing');
const keyArg = args.find((a) => a.startsWith('--key='))?.slice(6);
const cfg = loadConfig();
const keysFromEnv = !!process.env.PGHL_DATA_KEY;

const r = rotateDataKey({ dataDir: cfg.dataDir, dbFile: cfg.dbFile, secret: cfg.secret, dataKey: cfg.dataKey, previousDataKeys: cfg.previousDataKeys, newKey: keyArg, dryRun, keysFromEnv });
console.log(`${r.values} sealed values across ${r.rows} rows (${r.tables.join(', ') || '–'})`);
if (r.failed.length) {
  console.error(`Aborted: ${r.failed.length} values could not be opened with the known keys:\n  ${r.failed.slice(0, 20).join('\n  ')}`);
  console.error('If an old key is missing, add it to data.key.previous (one key per line) or PGHL_DATA_KEY_PREVIOUS.');
  process.exit(1);
}
if (dryRun) process.exit(0);
console.log(`New data key active (ID ${r.kid}).`);
if (keysFromEnv) {
  console.log(`\nSet these environment variables and restart:\n  PGHL_DATA_KEY=${r.newKey}\n  PGHL_DATA_KEY_PREVIOUS=${[cfg.dataKey, ...(cfg.previousDataKeys ?? [])].filter(Boolean).join(',')}`);
} else console.log(`Saved to ${cfg.dataDir}/data.key (previous key in data.key.previous).`);
if (signing) {
  if (process.env.PGHL_SECRET) console.log('\nPGHL_SECRET is set in the environment; set the new value yourself (for example, openssl rand -hex 32).');
  else {
    const s = rotateSigningSecret(cfg.dataDir);
    console.log(`\nNew signing secret written to ${s.file} (backup: ${s.backup}). Old unsubscribe, survey, and tracking links will no longer work.`);
  }
}
