#!/usr/bin/env node
/**
 * Live smoke test of the Werkstatt (wish → build) on a running instance – it reads, it never builds and it never
 * spends: the "dry run" checks policy, AI connection, budget, estimate and prompt size WITHOUT asking the model.
 *
 *   PGHL_BASE_URL=https://crm.example.com PGHL_AGENCY_KEY=pghla_… node scripts/werkstatt-smoke.mjs
 *   node scripts/werkstatt-smoke.mjs --base https://crm.example.com --session <pghl_session cookie> --location "Praxis Sonnenweg"
 *
 * Options
 *   --base <url>        address of the instance (or PGHL_BASE_URL)
 *   --key <pghla_…>     agency API key, admin rights (or PGHL_AGENCY_KEY) – Einstellungen → Agentur → API-Schlüssel
 *   --session <value>   the pghl_session cookie of an admin login instead of a key (or PGHL_SESSION)
 *   --location <x>      sub-account (id or name) to check; default: the first one
 *   --user <email>      also tell whether this person may build ("Mia darf bauen: ja/nein")
 *   --wish "<text>"     sample wish for the dry run
 *   --live-plan         OPT-IN, spends a few cents: really asks the AI for a plan, prints it, then cancels the order
 *   --json              machine-readable result
 *
 * Exit code 0 = everything needed is in place, 1 = something blocks building (see the lines marked FAIL).
 */

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, env) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : (env && process.env[env]) || '';
};
if (flag('help') || flag('h')) {
  console.log(`Usage: PGHL_BASE_URL=… PGHL_AGENCY_KEY=pghla_… node scripts/werkstatt-smoke.mjs [--location <id|name>] [--user <email>] [--wish "…"] [--live-plan] [--json]`);
  process.exit(0);
}

const base = opt('base', 'PGHL_BASE_URL').replace(/\/$/, '');
const key = opt('key', 'PGHL_AGENCY_KEY');
const session = opt('session', 'PGHL_SESSION');
const wish = opt('wish') || 'I want to see at a glance which deals have not been touched for over 14 days, with green, yellow, and red indicators.';
const json = flag('json');
if (!base || (!key && !session)) {
  console.error('Missing the URL (PGHL_BASE_URL), agency key (PGHL_AGENCY_KEY), or session (PGHL_SESSION). Run with --help for details.');
  process.exit(2);
}

const results = [];
const out = (level, title, detail = '') => {
  results.push({ level, title, detail });
  if (!json) console.log(`${{ ok: ' OK  ', warn: 'WARN ', fail: 'FAIL ', info: ' ··  ' }[level]} ${title}${detail ? `\n       ${String(detail).split('\n').join('\n       ')}` : ''}`);
};
const head = (t) => !json && console.log(`\n== ${t}`);

let location = '';
async function call(method, path, body, extra = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-pghl': '1',
      ...(key ? { authorization: `Bearer ${key}` } : { cookie: `pghl_session=${session}` }),
      ...(location ? { 'x-location-id': location } : {}),
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  }).catch((e) => ({ ok: false, status: 0, text: async () => String(e.message || e) }));
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { ok: res.ok, status: res.status, data };
}
const err = (r) => (r.status === 0 ? `Connection failed: ${r.data}` : `${r.status} ${typeof r.data === 'object' && r.data?.error ? r.data.error : String(r.data).slice(0, 120)}`);
const usd = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function main() {
  head(`Connecting to ${base}`);
  const health = await fetch(`${base}/healthz`).then((r) => r.ok).catch(() => false);
  out(health ? 'ok' : 'warn', health ? 'Server responds (/healthz)' : 'No /healthz response; check the URL');

  const locs = await call('GET', '/api/locations');
  if (!locs.ok) {
    out('fail', 'Login rejected for this key or session', `${err(locs)}\nAdmin access is required (an agency key with write access or an admin session).`);
    return;
  }
  out('ok', 'Logged in as admin', `${locs.data.length} sub-account${locs.data.length === 1 ? '' : 's'}`);
  const want = opt('location').toLowerCase();
  const pick = want ? locs.data.find((l) => l.id === opt('location') || String(l.name).toLowerCase() === want) ?? locs.data.find((l) => String(l.name).toLowerCase().includes(want)) : locs.data[0];
  if (!pick) {
    out('fail', `Sub-account "${opt('location')}" not found`, `Available: ${locs.data.map((l) => l.name).join(', ')}`);
    return;
  }
  location = pick.id;
  out('info', `Checking sub-account "${pick.name}"`, pick.id);

  head('Policy (Workshop → Policy)');
  const pol = await call('GET', '/api/werkstatt/policy');
  if (!pol.ok) out('fail', 'Unable to read policy', err(pol));
  else {
    const p = pol.data.policy;
    const names = (ids, list, f) => ids.map((id) => list.find((x) => x.id === id)).filter(Boolean).map(f);
    out('info', `Who can build: ${{ admins: 'admins only (default)', team: 'the team', everyone: 'everyone' }[p.who] ?? p.who}`);
    const users = names(p.allow_users, pol.data.users, (u) => `${u.name} (${u.email})`);
    const locsAllowed = names(p.allow_locations, pol.data.locations, (l) => l.name);
    out('info', `Additional allowlist: ${users.length ? users.join(', ') : 'no users'}${locsAllowed.length ? ` · Sub-accounts: ${locsAllowed.join(', ')}` : ''}`);
    out('info', `Admin approval: ${p.approval ? 'yes (in-app notice, push, and email)' : 'no'} · Monthly budget ${usd(p.budgets?.[pick.id] ?? p.budget_usd)} per sub-account · AI repair rounds: ${p.repair_rounds}`);
    const gate = p.model_gate;
    out('info', `Model gate: ${gate.enabled ? `top-tier models only${gate.newer ? ' (including newer versions)' : ''}${gate.extra.length ? `, custom patterns: ${gate.extra.join(', ')}` : ''}; stage 1 with standard models: ${gate.stage1_normal ? 'yes' : 'no'}` : 'disabled; all models are allowed'}`);
    const lic = pol.data.license;
    out('info', `Pro features (marketplace, signed plugins, second opinion, percentage rollout): ${lic.pro ? `enabled${lic.stub ? ' (no license system is built in; all features are on)' : ''}` : 'LOCKED — no Pro license'} · custom signing keys: ${p.trusted_keys.length}`);
    out('info', `Server logic: ${p.server_logic} · Core features: ${p.core.repo ? `${p.core.repo} (${p.core.agent === 'claude' ? '@claude' : '@codex'})` : 'no repository configured'}`);
    const sb = pol.data.sandbox;
    out(sb.ok ? 'ok' : 'warn', sb.ok ? `Script sandbox ready (Node ${sb.node}, network: ${sb.network === 'namespace' ? 'namespace isolation' : 'process-level restriction'})` : 'Script sandbox unavailable; declarative plugins only', sb.reason ?? '');
    const who = opt('user').toLowerCase();
    if (who) {
      const u = pol.data.users.find((x) => String(x.email).toLowerCase() === who);
      if (!u) out('warn', `User ${who} not found`);
      else {
        const granted = p.allow_users.includes(u.id);
        const may = u.role === 'admin' || granted || p.who === 'everyone' || p.who === 'team';
        out(may ? 'ok' : 'warn', `${u.name} can build: ${may ? 'yes' : 'no'}`, u.role === 'admin' ? 'Admin' : granted ? 'explicitly allowlisted' : p.who === 'team' ? 'Team (Settings permission required)' : p.who === 'everyone' ? 'everyone is allowed' : 'admins only; add this user under "Additional allowlist"');
      }
    }
  }

  head('AI connections (Settings → AI providers)');
  const ai = await call('GET', '/api/ai-connections');
  if (!ai.ok) out('warn', 'Unable to read AI connections', err(ai));
  else {
    const list = ai.data.connections.filter((c) => (c.capabilities ?? []).includes('text'));
    if (!list.length) out('info', 'No custom text connection configured (the AI assistant Anthropic/OpenAI key is used instead)');
    for (const c of list) out(c.enabled && c.key_set ? 'ok' : 'warn', `${c.label || c.provider_label} (${c.scope === 'agency' ? 'agency' : 'sub-account'}, ${c.provider}) – model ${c.models?.text || c.model || '?'}`, `${c.enabled ? 'on' : 'OFF'} · key ${c.key_set ? c.key_hint : 'MISSING'}${c.status ? ` · last check: ${c.status}` : ''}`);
    const eff = ai.data.routing?.effective?.text;
    out(eff ? 'ok' : 'info', eff ? `Text requests use "${eff.label}" (${eff.model})` : 'No text routing configured; using the AI assistant provider');
  }

  head('Dry run: plan for an example request (no AI call or cost)');
  const dry = await call('GET', `/api/werkstatt/dry-run?text=${encodeURIComponent(wish)}`);
  if (!dry.ok) out('fail', 'Dry run failed', err(dry));
  else {
    const d = dry.data;
    out('info', `Request: ${wish.slice(0, 110)}${wish.length > 110 ? ' …' : ''}`);
    out(d.policy.allowed ? 'ok' : 'fail', d.policy.allowed ? 'Policy allows building' : 'Policy blocks building', d.policy.allowed ? `Approval required: ${d.policy.needs_approval ? 'yes' : 'no'}` : d.problems[0]);
    out(d.ai.ready ? 'ok' : 'fail', d.ai.ready ? `AI ready: ${d.ai.label} · ${d.ai.model}${d.ai.key_source ? ` (key: ${d.ai.key_source})` : ''}` : 'AI is not ready', d.ai.problem ?? '');
    const g = d.model_gate;
    out(g.ok ? 'ok' : 'warn', g.ok ? `Model for mini-apps: ${g.model}${g.matched ? ` (${g.matched})` : ''}` : `Model "${g.model}" is not top-tier; mini-apps cannot be built with it`, g.ok ? `Reasoning level ${g.effort.label || 'not sent'}${g.effort.note ? ` – ${g.effort.note}` : ''}` : `${g.message}\nStage 1 planning and building: ${g.plan_ok ? 'yes' : 'no'}`);
    out(g.review.model ? (g.review.ok && g.review.differs ? 'ok' : 'warn') : 'info', g.review.model ? `Second opinion (Pro): ${g.review.model}${g.review.ok ? '' : ' – not a top-tier model'}${g.review.differs ? '' : ' – same model used for building'}` : 'Second opinion (Pro): no second model configured (AI providers → "Workshop: Second opinion")');
    out(d.budget.problem ? 'fail' : 'ok', `Budget: ${usd(d.budget.used_usd)} von ${usd(d.budget.limit_usd)} verbraucht`, d.budget.problem ?? '');
    out('info', `Estimated cost: plan ≈ ${usd(d.estimate.plan.typical_usd)} · mini-app ≈ ${usd(d.estimate.build.typical_usd)} (up to ${usd(d.estimate.build.max_usd)}) · change ≈ ${usd(d.estimate.change.typical_usd)}`);
    out('info', `Prompt: etwa ${d.prompt.approx_tokens} Token + Schema ${d.prompt.schema_bytes} Byte`);
    out(d.sandbox.ok ? 'ok' : 'warn', d.sandbox.ok ? 'Plugin script sandbox ready' : 'Sandbox unavailable', d.sandbox.reason ?? '');
    for (const p of d.problems) if (!results.some((r) => r.detail === p || r.title === p)) out('fail', p);
    out('info', d.note);
  }

  head('Core feature proposals (GitHub)');
  const gh = await call('GET', '/api/werkstatt/core/github');
  if (!gh.ok) out('warn', 'Unable to read GitHub status', err(gh));
  else out(gh.data.ready ? 'ok' : 'warn', gh.data.ready ? 'GitHub token and repository are configured' : 'Core feature issues are not available yet', gh.data.hint);

  if (flag('live-plan')) {
    head('Live plan (uses AI budget!)');
    const b = await call('POST', '/api/werkstatt/builds', { text: wish });
    if (!b.ok) out('fail', 'Build request was not created', err(b));
    else {
      let cur = b.data;
      for (let i = 0; i < 90 && cur.status === 'planning'; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const g = await call('GET', `/api/werkstatt/builds/${b.data.id}`);
        if (g.ok) {
          cur = g.data;
          if (!json && cur.progress?.label) process.stdout.write(`\r       … ${cur.progress.label}          `);
        }
      }
      if (!json) process.stdout.write('\n');
      if (cur.status === 'planned') out('ok', `Plan: ${cur.plan.title} (stage ${cur.stage}: ${cur.stage_label})`, `${cur.plan.summary}\nCost so far ${usd(cur.cost_usd)}`);
      else out('fail', `Plan was not created (${cur.status_label})`, cur.error);
      await call('POST', `/api/werkstatt/builds/${b.data.id}/cancel`);
      out('info', 'Build request cancelled; nothing was built');
    }
  }
}

await main();
const fails = results.filter((r) => r.level === 'fail').length;
const warns = results.filter((r) => r.level === 'warn').length;
if (json) console.log(JSON.stringify({ ok: fails === 0, fails, warns, results }, null, 2));
else console.log(`\n${fails ? `${fails} issue${fails === 1 ? '' : 's'}` : 'Everything is ready'}${warns ? `, ${warns} warning${warns === 1 ? '' : 's'}` : ''}.`);
process.exit(fails ? 1 : 0);
