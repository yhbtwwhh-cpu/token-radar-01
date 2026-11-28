// A token-radar-01 entry (Node 22, standard library only).
//
// The program reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>), fits the
// calibrated model in lib/model.ts, ranks every protocol whose record carries no market cap, writes
// /output/board.json and /output/data.js, writes the pre-rendered dashboard page, copies this
// repository's dashboard/ and screenshots/ to /output, and writes /output/dossier.json with the
// vendored make.fun library. The page is static and needs no network.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json

import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { renderIndex } from './lib/render.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps: the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '');
const inputFile = inputArg === ''
  ? (existsSync('/input/snapshot.json') ? '/input/snapshot.json' : join(here, 'input', 'snapshot.json'))
  : (inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json'));
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board, exclusions: radar.audit, ablation: radar.ablation })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    chmodSync(join(to, name), 0o644);
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
// The watchlist rows are static HTML: regenerate index.html from the board this run produced, and write
// the same bytes back to the repository's dashboard/ so the committed tree always equals the build
// product. The write-back is best-effort: a read-only checkout still builds the correct /output.
const renderedIndex = renderIndex(radar);
writeFileSync(join(out, 'dashboard', 'index.html'), renderedIndex);
try {
  writeFileSync(join(here, 'dashboard', 'index.html'), renderedIndex);
} catch {
  // Read-only source tree: /output is authoritative and scripts/check.mjs flags any drift.
}
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS }));

const m = radar.metrics;
const h = radar.hygiene;
const a = radar.audit;
const arms = radar.ablation.map((arm) => `#${arm.id} rho=${arm.spearman.toFixed(4)} MedAE=${arm.median_ape_pct.toFixed(2)}%`).join(' | ');
const rules = a.rules.map((r) => `${r.key}=${r.count}`).join(' ');
process.stdout.write(
  `token radar: winner arm ${m.winning_arm} (${m.model_kind}) LOO Spearman rho=${m.loo_spearman.toFixed(4)} median error=${m.median_ape_pct.toFixed(2)}% on ${m.n_eval} cleaned records\n` +
    `token radar: ablation ${arms}\n` +
    `token radar: cleaning nonpositive_mcap=${h.nonpositive_mcap} cex_removed=${h.cex_removed_training} tiny_tvl_removed=${h.tiny_tvl_removed_training} outliers_removed=${h.outliers_removed_training} training=${h.training_records} (band ${m.outlier_band_low}–${m.outlier_band_high}x)\n` +
    `token radar: hygiene micro_tvl=${h.micro_tvl} family_members=${h.family_members} missing_age=${h.missing_age} null_momentum=${h.null_momentum}\n` +
    `token radar: exclusions total=${a.excluded_total} of ${a.no_mcap} no-mcap records (${rules}) candidates=${a.candidates} watchlist=${a.watchlist_covered}/${a.watchlist_size} overrides=${a.watchlist_overrides}\n` +
    `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} ranked board rows (${radar.live.length} live-token records set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
