// Local gate checks for the token-radar entry. Run after main.ts:
//   node main.ts --input input/snapshot.json --output out && node scripts/check.mjs
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from '../vendor/makefun-board.ts';
import { gasTierFor, recommendedChainFor } from '../lib/farm.ts';
import { familyKey, hasTokenRecord, isOfficialBridgeOrWrapped } from '../lib/model.ts';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'out');
const SNAP = JSON.parse(readFileSync(join(ROOT, 'input', 'snapshot.json'), 'utf8'));
const fail = [];
const ok = [];
const check = (cond, label, detail = '') => (cond ? ok.push(label) : fail.push(`${label}${detail ? `: ${detail}` : ''}`));

const boardRaw = readFileSync(join(OUT, 'board.json'), 'utf8');
let board;
try { board = JSON.parse(boardRaw); } catch { check(false, 'board.json parses', 'invalid JSON'); board = { rows: [] }; }
const rows = Array.isArray(board) ? board : board.rows;
check(Array.isArray(rows), 'board rows is an array');
check(rows.length >= 100 && rows.length <= 4000, 'board row count 100..4000', String(rows.length));

const audit = board.exclusions;
check(audit && typeof audit === 'object', 'board carries an exclusions block');
if (audit) {
  check(audit.snapshot_protocols === SNAP.protocols.length, 'audit snapshot count matches', String(audit.snapshot_protocols));
  check(audit.no_mcap + audit.listed_traded === audit.snapshot_protocols, 'audit split adds to the snapshot');
  check(audit.no_mcap === SNAP.protocols.filter((p) => p.mcap_usd === null).length, 'audit no-mcap count matches');
  check(Array.isArray(audit.rules) && audit.rules.length === 5, 'audit has five rules', String(audit.rules && audit.rules.length));
  if (Array.isArray(audit.rules)) {
    const sum = audit.rules.reduce((n, r) => n + r.count, 0);
    check(sum === audit.excluded_total, 'audit rule counts sum to excluded_total', `${sum} vs ${audit.excluded_total}`);
    check(audit.excluded_total + audit.candidates === audit.no_mcap, 'audit excluded + candidates = no_mcap');
    check(audit.candidates === rows.length, 'audit candidates = board rows', `${audit.candidates} vs ${rows.length}`);
    check(audit.watchlist_covered === SNAP.watchlist.length, 'audit watchlist 40/40', `${audit.watchlist_covered}/${SNAP.watchlist.length}`);
    for (const r of audit.rules) {
      check(typeof r.key === 'string' && typeof r.label === 'string' && Number.isInteger(r.count), `audit rule shape ${r.key}`);
      check(Array.isArray(r.examples) && r.examples.every((e) => SNAP.protocols.some((p) => p.slug === e)), `audit examples are snapshot slugs ${r.key}`);
    }
  }
}
check(rows.length >= 200 && rows.length <= 340, 'board size in the rework band 200..340', String(rows.length));

const bySlug = new Map(SNAP.protocols.map((p) => [p.slug, p]));
const watch = new Set(SNAP.watchlist);
const seen = new Set();
for (const r of rows) {
  if (!r || typeof r !== 'object') { check(false, 'every row is an object'); continue; }
  check(typeof r.slug === 'string' && r.slug.length >= 1 && r.slug.length <= 128 && !/\s/.test(r.slug), `slug shape ${r.slug}`);
  const p = bySlug.get(r.slug);
  check(p !== undefined, `slug is a snapshot protocol ${r.slug}`);
  check(!seen.has(r.slug), `slug is unique ${r.slug}`);
  seen.add(r.slug);
  check(typeof r.name === 'string' && r.name.length > 0, `name non-empty ${r.slug}`);
  check(Number.isSafeInteger(r.rank) && r.rank > 0, `rank positive integer ${r.slug}`);
  check(Number.isSafeInteger(r.implied_value_usd) && r.implied_value_usd > 0 && r.implied_value_usd <= 100_000_000_000_000, `implied value positive integer <=1e14 ${r.slug}`);
  check(Number.isSafeInteger(r.value_p25) && r.value_p25 > 0, `P25 positive integer ${r.slug}`);
  check(Number.isSafeInteger(r.value_p75) && r.value_p75 > 0, `P75 positive integer ${r.slug}`);
  check(r.value_p25 <= r.implied_value_usd && r.implied_value_usd <= r.value_p75, `P25 <= P50 <= P75 ${r.slug}`);
  check(Number.isInteger(r.n_peers) && r.n_peers >= 0, `n_peers is a count ${r.slug}`);
  check(Array.isArray(r.peer_comps) && r.peer_comps.length === 3, `3 peer comps ${r.slug}`, String(r.peer_comps && r.peer_comps.length));
  check(typeof r.momentum_tag === 'string' && r.momentum_tag.length > 0, `7d momentum tag carried ${r.slug}`);
  check(Array.isArray(r.farm_steps) && r.farm_steps.length >= 3 && r.farm_steps.length <= 12, `farm_steps count 3..12 ${r.slug}`);
  if (Array.isArray(r.farm_steps)) {
    for (const s of r.farm_steps) check(typeof s === 'string' && s.trim().length >= 20 && s.trim().length <= 600, `farm step length 20..600 ${r.slug}`, String(typeof s === 'string' ? s.trim().length : typeof s));
  }
  if (p) {
    check(p.mcap_usd === null, `board row has no mcap ${r.slug}`);
    if (!watch.has(r.slug)) {
      check(!hasTokenRecord(p), `board row is not token-recorded ${r.slug}`);
      check(p.category !== 'CEX', `board row is not CEX ${r.slug}`);
      check(p.category !== 'Bridge', `board row is not Bridge category ${r.slug}`);
      check(!isOfficialBridgeOrWrapped(p), `board row is not an official bridge/wrapped asset ${r.slug}`);
      const family = familyKey(p.slug);
      const familyHasToken = SNAP.protocols.some((q) => familyKey(q.slug) === family && (q.mcap_usd !== null || hasTokenRecord(q)));
      check(!familyHasToken, `board row's family has no token ${r.slug}`);
    }
    const route = recommendedChainFor(p.chains);
    check(r.recommended_chain === route.chain, `recommended chain is cheapest ${r.slug}`, `${r.recommended_chain} vs ${route.chain}`);
    check(r.first_chain === (p.chains[0] ?? route.chain), `first chain is chains[0] ${r.slug}`);
    check(r.route_chain_count === Math.max(1, p.chains.length), `route chain count ${r.slug}`);
    check(r.primary_chain === r.recommended_chain, `primary chain is the routed chain ${r.slug}`);
    check(r.gas_per_action === gasTierFor(r.recommended_chain).gas_usd, `gas per action is the routed tier ${r.slug}`);
    check(Math.abs(r.farm_cost_usd - r.onchain_actions * r.gas_per_action) < 1e-9, `farm cost uses the routed tier ${r.slug}`);
    const expectedSavings = Math.round(r.onchain_actions * (gasTierFor(r.first_chain).gas_usd - r.gas_per_action) * 100) / 100;
    check(Math.abs(r.route_savings_usd - expectedSavings) < 1e-9, `route savings is first chain minus routed ${r.slug}`);
  }
}
check(rows.some((r) => r.recommended_chain !== r.first_chain), 'at least one row routes to a cheaper chain');
for (const slug of watch) check(seen.has(slug), `watchlist covered ${slug}`);
check(rows.filter((r) => r.watchlist === true).length === SNAP.watchlist.length, 'watchlist rows are starred', String(rows.filter((r) => r.watchlist === true).length));

const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
check(ranks.length === rows.length && ranks.every((r, i) => r === i + 1), 'ranks are exactly 1..N');
check(rows[0]?.rank === 1 && rows[rows.length - 1]?.rank === rows.length, 'ranks 1 and N at the ends');
let monotone = true;
for (let i = 1; i < rows.length; i++) if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) monotone = false;
check(monotone, 'implied value does not rise as rank ascends');
check(new Set(rows.map((r) => r.implied_value_usd)).size > 1, 'implied values are not all the same');

// Ablation and calibration metadata.
const ablation = board.ablation;
check(Array.isArray(ablation) && ablation.length === 4, 'ablation has four arms', String(ablation && ablation.length));
if (Array.isArray(ablation) && ablation.length === 4) {
  const best = ablation.reduce((a, b) => (b.median_ape_pct < a.median_ape_pct || (b.median_ape_pct === a.median_ape_pct && b.spearman > a.spearman) ? b : a));
  check([1, 2, 3, 4].every((id) => ablation.some((a) => a.id === id)), 'ablation arm ids 1..4');
  check(best.id === 2 || best.id === 3 || best.id === 4 || best.id === 1, 'ablation has a winner');
  for (const a of ablation) {
    check(typeof a.spearman === 'number' && Number.isFinite(a.spearman), `ablation rho finite ${a.id}`);
    check(typeof a.median_ape_pct === 'number' && Number.isFinite(a.median_ape_pct), `ablation MedAE finite ${a.id}`);
    check(a.n_eval === 115, `ablation evaluated on 115 cleaned records ${a.id}`, String(a.n_eval));
  }
}

// Dashboard source.
const dashDir = join(OUT, 'dashboard');
const files = [];
let bytes = 0;
(function walk(rel) {
  for (const e of readdirSync(join(dashDir, rel), { withFileTypes: true })) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { check(!e.name.startsWith('.'), `no dot-directory dashboard/${p}`); walk(p); }
    else if (e.isFile()) { files.push(p); bytes += lstatSync(join(dashDir, p)).size; }
  }
})('');
check(files.includes('index.html'), 'dashboard has index.html');
check(
  existsSync(join(ROOT, 'dashboard', 'index.html')) &&
    readFileSync(join(ROOT, 'dashboard', 'index.html')).equals(readFileSync(join(dashDir, 'index.html'))),
  'repo dashboard/index.html equals the generated page',
);
check(files.some((f) => f.endsWith('.css')), 'dashboard has a .css file');
check(files.some((f) => f.endsWith('.js')), 'dashboard has a .js file');
check(files.length <= 400, 'dashboard file count <=400', String(files.length));
check(bytes <= 4_194_304, 'dashboard bytes <=4 MiB', String(bytes));
check(bytes <= 65_536, 'dashboard source <=64 KiB', String(bytes));
for (const f of files) {
  check(/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(f.split('/').pop()), `plain file name ${f}`);
  const text = readFileSync(join(dashDir, f), 'utf8');
  check(!/https?:\/\//i.test(text), `no network address in dashboard/${f}`);
}
check(existsSync(join(OUT, 'data.js')), 'data.js written beside dashboard/');
const data = JSON.parse(readFileSync(join(OUT, 'data.js'), 'utf8').replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
check(Array.isArray(data.calibration) && data.calibration.length === 128, 'calibration scatter has 128 points', String(data.calibration && data.calibration.length));
check(Array.isArray(data.calibration) && data.calibration.filter((p) => p.in_training).length === 115, 'calibration has 115 training points');
check(data.metrics && data.metrics.winning_arm >= 1 && data.metrics.winning_arm <= 4, 'data metrics name the winning arm');
check(data.metrics && data.metrics.n_watchlist_covered === 40, 'data metrics watchlist 40/40');

// Screenshots.
const shotsDir = join(OUT, 'screenshots');
const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.') && statSync(join(shotsDir, n)).isFile());
check(shots.length >= 3 && shots.length <= 4, 'screenshots count 3..4', String(shots.length));
function imageSize(buf) {
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return { type: 'png', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let p = 2;
    while (p + 9 < buf.length) {
      if (buf[p] !== 0xff) { p++; continue; }
      const marker = buf[p + 1];
      if (marker >= 0xc0 && marker <= 0xc3) return { type: 'jpeg', h: buf.readUInt16BE(p + 5), w: buf.readUInt16BE(p + 7) };
      p += 2 + buf.readUInt16BE(p + 2);
    }
  }
  return null;
}
for (const name of shots) {
  const buf = readFileSync(join(shotsDir, name));
  const size = imageSize(buf);
  check(size !== null, `whole PNG/JPEG ${name}`);
  check(buf.length <= 524_288, `screenshot <=512 KiB ${name}`, String(buf.length));
  if (size) {
    const long = Math.max(size.w, size.h), short = Math.min(size.w, size.h);
    check(long <= 1440, `long side <=1440 ${name}`, `${size.w}x${size.h}`);
    check(short >= 800, `short side >=800 ${name}`, `${size.w}x${size.h}`);
  }
}

// Dossier equality with the vendored builder.
const rebuilt = buildDossier(OUT, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } });
const written = readFileSync(join(OUT, 'dossier.json'));
check(createHash('sha256').update(rebuilt).digest('hex') === createHash('sha256').update(written).digest('hex'), 'dossier.json equals buildDossier output');

console.log(`checks: ${ok.length} passed, ${fail.length} failed`);
for (const f of fail) console.log(`FAIL ${f}`);
process.exit(fail.length === 0 ? 0 : 1);
