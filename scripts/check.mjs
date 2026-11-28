// Local gate checks for the token-radar entry. Run after main.ts:
//   node main.ts --input input/snapshot.json --output out && node scripts/check.mjs
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from '../vendor/makefun-board.ts';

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

const bySlug = new Map(SNAP.protocols.map((p) => [p.slug, p]));
const seen = new Set();
const watch = new Set(SNAP.watchlist);
for (const r of rows) {
  if (!r || typeof r !== 'object') { check(false, 'every row is an object'); continue; }
  check(typeof r.slug === 'string' && r.slug.length >= 1 && r.slug.length <= 128 && !/\s/.test(r.slug), `slug shape ${r.slug}`);
  check(bySlug.has(r.slug), `slug is a snapshot protocol ${r.slug}`);
  check(!seen.has(r.slug), `slug is unique ${r.slug}`);
  seen.add(r.slug);
  check(typeof r.name === 'string' && r.name.length > 0, `name non-empty ${r.slug}`);
  check(Number.isSafeInteger(r.rank) && r.rank > 0, `rank positive integer ${r.slug}`);
  check(Number.isSafeInteger(r.implied_value_usd) && r.implied_value_usd > 0 && r.implied_value_usd <= 100_000_000_000_000, `implied value positive integer <=1e14 ${r.slug}`);
  check(Array.isArray(r.farm_steps) && r.farm_steps.length >= 3 && r.farm_steps.length <= 12, `farm_steps count 3..12 ${r.slug}`);
  if (Array.isArray(r.farm_steps)) {
    for (const s of r.farm_steps) check(typeof s === 'string' && s.trim().length >= 20 && s.trim().length <= 600, `farm step length 20..600 ${r.slug}`, String(typeof s === 'string' ? s.trim().length : typeof s));
  }
}
for (const slug of watch) check(seen.has(slug), `watchlist covered ${slug}`);
const launchRows = rows.filter((r) => r.launch_candidate === true);
check(launchRows.length >= 100, 'launch candidates at least 100', String(launchRows.length));
for (const slug of watch) {
  const row = rows.find((r) => r.slug === slug);
  check(row !== undefined && row.launch_candidate === true, `watchlist row is a launch candidate ${slug}`);
}

const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
check(ranks.length === rows.length && ranks.every((r, i) => r === i + 1), 'ranks are exactly 1..N');
let monotone = true;
for (let i = 1; i < rows.length; i++) if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) monotone = false;
check(monotone, 'implied value does not rise as rank ascends');
check(new Set(rows.map((r) => r.implied_value_usd)).size > 1, 'implied values are not all the same');

// The brief's own stronger invariants.
check(rows.length === 614, 'brief: 614 board rows', String(rows.length));
check(rows[0]?.rank === 1 && rows[rows.length - 1]?.rank === 614, 'brief: ranks 1 and 614 at the ends');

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
check(files.some((f) => f.endsWith('.css')), 'dashboard has a .css file');
check(files.some((f) => f.endsWith('.js')), 'dashboard has a .js file');
check(files.length <= 400, 'dashboard file count <=400', String(files.length));
check(bytes <= 4_194_304, 'dashboard bytes <=4 MiB', String(bytes));
check(bytes <= 52_000, 'brief: dashboard source <=52,000 bytes', String(bytes));
for (const f of files) {
  check(/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(f.split('/').pop()), `plain file name ${f}`);
  const text = readFileSync(join(dashDir, f), 'utf8');
  check(!/https?:\/\//i.test(text), `no network address in dashboard/${f}`);
}
check(existsSync(join(OUT, 'data.js')), 'data.js written beside dashboard/');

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
