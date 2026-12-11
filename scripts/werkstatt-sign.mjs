#!/usr/bin/env node
/**
 * Signs and checks plugin bundles (Ed25519) – for publishers of plugin catalogues (HyperLevel itself, or you).
 *
 *   node scripts/werkstatt-sign.mjs keygen [--id gohigh-2026] [--out ./keys]       make a key pair (private key stays with you!)
 *   node scripts/werkstatt-sign.mjs sign  <bundle.json> --key <private.pem> --id <key id> [--out signed.json]
 *   node scripts/werkstatt-sign.mjs verify <bundle.json> --public <base64 or pem file> [--id <key id>]
 *
 * `keygen` prints the PUBLIC key (base64): that goes into server/services/werkstatt/trusted-keys.ts (HyperLevel) or
 * Workshop → Policy → "Signed plugins" / PGHL_PLUGIN_TRUSTED_KEYS (a self-hoster's own catalogue). The private key
 * is a PKCS#8 PEM file – never commit it. What is signed: the canonical JSON of { format, bundle_version, plugin, version,
 * integrity } (same rules as services/werkstatt/signing.ts, which checks the signature in the app).
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [cmd, ...rest] = process.argv.slice(2);
const opt = (n) => {
  const i = rest.indexOf(`--${n}`);
  return i >= 0 && rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[i + 1] : '';
};
const file = rest.find((a, i) => !a.startsWith('--') && !(i > 0 && rest[i - 1].startsWith('--')));
const fail = (m) => {
  console.error(m);
  process.exit(1);
};

const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, sortKeys(x)])) : v);
const bytes = (b) => Buffer.from(JSON.stringify(sortKeys({ format: b.format, bundle_version: b.bundle_version, plugin: b.plugin, version: b.version, integrity: b.integrity })), 'utf8');
const readBundle = (f) => {
  if (!f || !existsSync(f)) fail('Bundle file not found. Usage: node scripts/werkstatt-sign.mjs <keygen|sign|verify> …');
  try {
    const b = JSON.parse(readFileSync(f, 'utf8'));
    if (b?.format !== 'gohigh-plugin') fail('This is not a plugin bundle (format "gohigh-plugin" is missing).');
    return b;
  } catch (e) {
    return fail(`Unable to read file: ${e.message}`);
  }
};

if (cmd === 'keygen') {
  const id = opt('id') || 'gohigh-key';
  const out = opt('out') || '.';
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  mkdirSync(out, { recursive: true });
  const priv = join(out, `${id}.private.pem`);
  if (existsSync(priv)) fail(`${priv} already exists; refusing to overwrite it for security reasons.`);
  writeFileSync(priv, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  try {
    chmodSync(priv, 0o600);
  } catch {
    /* not supported here */
  }
  const pub = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  writeFileSync(join(out, `${id}.public.txt`), `${pub}\n`);
  console.log(`Private key: ${priv}  (keep secret; never commit it)`);
  console.log(`Public key (base64):\n${pub}\n`);
  console.log(`In trusted-keys.ts:  { id: '${id}', label: '…', public_key: '${pub}', gohigh: true }`);
} else if (cmd === 'sign') {
  const b = readBundle(file);
  const keyFile = opt('key');
  const id = opt('id');
  if (!keyFile || !id) fail('Missing --key <private.pem> and --id <key-id>.');
  const key = createPrivateKey(readFileSync(keyFile, 'utf8'));
  if (key.asymmetricKeyType !== 'ed25519') fail('The key is not an Ed25519 key.');
  const signed = { ...b, signature: { alg: 'ed25519', key_id: id, sig: sign(null, bytes(b), key).toString('base64') } };
  const out = opt('out') || file.replace(/\.json$/, '.signed.json');
  writeFileSync(out, `${JSON.stringify(signed, null, 2)}\n`);
  console.log(`Signed with "${id}" → ${out}`);
} else if (cmd === 'verify') {
  const b = readBundle(file);
  const pubArg = opt('public');
  if (!pubArg) fail('Missing --public <base64 or PEM file>.');
  const raw = existsSync(pubArg) ? readFileSync(pubArg, 'utf8').trim() : pubArg.trim();
  const pub = raw.includes('BEGIN') ? createPublicKey(raw) : createPublicKey({ key: Buffer.from(raw.replace(/\s+/g, ''), 'base64'), format: 'der', type: 'spki' });
  const s = b.signature;
  if (!s) fail('The bundle is not signed (unverified).');
  if (opt('id') && s.key_id !== opt('id')) fail(`The bundle is signed with "${s.key_id}", not "${opt('id')}".`);
  const ok = verify(null, bytes(b), pub, Buffer.from(String(s.sig), 'base64'));
  if (!ok) fail('The signature is INVALID; the bundle was modified or forged.');
  console.log(`Signature is valid (key "${s.key_id}").`);
} else {
  console.log('Usage: node scripts/werkstatt-sign.mjs keygen [--id <id>] [--out <directory>] | sign <bundle.json> --key <private.pem> --id <id> | verify <bundle.json> --public <base64|file>');
  process.exit(cmd ? 1 : 0);
}
