// The token radar's model: a calibrated, shrunk, interval-valued estimate of what a pre-token protocol's
// token would be worth if its record stayed as it is.
//
// The unit of change_7d was determined from the snapshot, never assumed. Across 754 reported values the
// median is -8.25 and the interquartile range is -11.54 to -2.51. Read as a fraction those would be a
// -825% weekly move at the median, which no TVL series does; read as per cent they are ordinary weekly
// TVL changes. The two small values (-0.0399 and 0.018) are also ordinary as per cent and absurd as a
// fraction. change_7d is therefore in per cent, and the model converts it to a fraction by dividing by
// 100 before clamping it to [-0.5, +1.0].
//
// Model, fitted only on the protocols whose mcap_usd is recorded (144 records; 16 of them carry 0 or
// -1, which has no logarithm and is set aside, leaving 128 positive market caps), in log space:
//
//   ln(mcap) ~ b0 + b1*ln(max(tvl, 10000)) + b2*growth + b3*ln(max(age_days, 1)) + b4*ln(chains)
//
// growth is change_7d/100 clamped to [-0.5, 1.0]; a missing change_7d or one outside the clamp is set to
// 0 and flagged. Age is as_of - listed_at in days; a missing listed_at contributes 0 and is flagged.
// The OLS fit, its normal equations and the leave-one-out refits are Node's standard library only.
//
// Category enters in exactly one place: a hierarchical empirical-Bayes residual adjustment. The mean log
// residual is taken per macro-sector and per category-within-sector over the listed calibration set. A
// category adjustment is applied only through n/(n+4), n the listed peers in that category; below three
// peers the sector adjustment is used through n_sector/(n_sector+4); when both are ~0 nothing is applied.
// Family members (slug with a trailing -vN stripped) are consolidated, TVLs summed, so v2/v3 do not
// double-count. The applied adjustment is winsorized to the [P2.5, P97.5] range of listed peers'
// log(mcap/TVL), and every implied multiple is clamped to the listed peers' observed [P1, P99] band,
// computed at run time.
//
// P50 = exp(prediction). P25/P75 = exp(prediction -/+ 0.674*s_local), where s is the standard deviation of
// the leave-one-out log residuals and s_local = s*sqrt(1 + 4/(n_peers+4)).

import {
  evMatrix,
  farmEfficiency,
  gasTierFor,
  planFor,
  sectorOf,
  SECTORS,
  type EvTier,
  type Sector,
} from './farm.ts';

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** A listed peer shown beside a board row. */
export interface PeerComp {
  slug: string;
  name: string;
  mcap_usd: number;
  tvl_usd: number;
  multiple: number;
}

/** One row of board.json and of the dashboard's detail view. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  sector: Sector;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: null;
  listed_at: string | null;
  age_days: number | null;
  token_status: 'pre-token' | 'token recorded, no mcap';
  launch_candidate: boolean;
  implied_value_usd: number;
  value_p25: number;
  value_p75: number;
  n_peers: number;
  peer_comps: PeerComp[];
  farm_steps: string[];
  ev: EvTier[];
  farm_efficiency: { net_usd: number; gas_drag: number; gas_usd: number; expected_usd: number };
  hygiene_flags: string[];
  family: string;
  family_note: string | null;
  primary_chain: string;
  gas_tier: string;
  gas_per_action: number;
  onchain_actions: number;
  model: {
    log_tvl: number;
    growth_used: number;
    age_term: number;
    chains_term: number;
    category_adjustment: number;
    sector_adjustment: number;
    adjustment_basis: 'category' | 'sector' | 'none';
    predicted_log_multiple: number;
    implied_multiple: number;
  };
}

/** A protocol whose token already trades: its market cap is a fact, not the model's claim. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  sector: Sector;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  change_7d: number | null;
  multiple: number;
}

/** The real validation numbers baked into the dashboard at build time. */
export interface ModelMetrics {
  n_listed_records: number;
  n_calibration: number;
  n_nonpositive_mcap: number;
  n_board: number;
  n_launch_candidates: number;
  n_watchlist: number;
  loo_spearman: number;
  median_ape_pct: number;
  residual_std: number;
  mult_band_low: number;
  mult_band_high: number;
  coefficients: { intercept: number; log_tvl: number; growth: number; log_age: number; log_chains: number };
  sector_counts: Record<string, number>;
}

/** How many protocols each data-hygiene rule caught, and what was done. */
export interface HygieneCounts {
  nonpositive_mcap: number;
  micro_tvl: number;
  tvl_floor_applied: number;
  spike_suspect: number;
  null_growth: number;
  family_members: number;
  token_recorded_no_mcap: number;
  missing_age: number;
}

/** Everything the dashboard renders. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  metrics: ModelMetrics;
  hygiene: HygieneCounts;
  sectors: readonly string[];
  watchlist: string[];
  rows: BoardRow[];
  live: LiveRow[];
}

/** The model's version label. */
export const MODEL_VERSION = 'radar-2 calibrated';

/** Planning assumptions and the model's fixed constants, stated in the dashboard. */
export const MODEL_CONSTANTS = {
  growth_floor: -0.5,
  growth_cap: 1,
  tvl_floor: 10_000,
  shrink_k: 4,
  p25_z: 0.674,
  winsor_low_pct: 2.5,
  winsor_high_pct: 97.5,
  band_low_pct: 1,
  band_high_pct: 99,
} as const;

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const LN = Math.log;
const EXP = Math.exp;

const clamp = (n: number, lo: number, hi: number): number => (n < lo ? lo : n > hi ? hi : n);

/** A whole day count from `asOf` to `listedAt`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The version-family key: a trailing -v1, -v2, -v2.1 and the like is stripped. */
export function familyKey(slug: string): string {
  return slug.replace(/-v\d+(?:\.\d+)*$/i, '');
}

/** Whether the protocol's DefiLlama record names no token at all (the watchlist's own test). */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The snapshot's own watchlist rule, minus its TVL floor: a launch-candidate subject, not a pool. */
const NON_LAUNCH_CATEGORY = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED_NAME = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_NAME = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** Whether a board row is a launch candidate under the snapshot's watchlist rule. */
export function isLaunchCandidate(p: SnapshotProtocol): boolean {
  return (
    p.gecko_id === null &&
    p.symbol === null &&
    !NON_LAUNCH_CATEGORY.has(p.category ?? '') &&
    !VERSIONED_NAME.test(p.name) &&
    !WRAPPED_NAME.test(p.name) &&
    !EXCHANGE_NAME.test(p.name)
  );
}

/** The growth term the model uses: change_7d in per cent -> a clamped fraction, or 0 when unusable. */
export function growthTerm(change: number | null): { growth: number; spike: boolean; missing: boolean } {
  if (change === null || !Number.isFinite(change)) return { growth: 0, spike: false, missing: true };
  const fraction = change / 100;
  if (fraction < MODEL_CONSTANTS.growth_floor || fraction > MODEL_CONSTANTS.growth_cap) {
    return { growth: 0, spike: true, missing: false };
  }
  return { growth: fraction, spike: false, missing: false };
}

/** One protocol's model features. */
interface Feature {
  p: SnapshotProtocol;
  age: number | null;
  growth: number;
  spike: boolean;
  missing_growth: boolean;
  micro: boolean;
  log_tvl: number;
  log_age: number;
  log_chains: number;
  sector: Sector;
  family: string;
}

/** A calibration row: features plus the recorded log market cap the fit learns from. */
interface CalibrationRow extends Feature {
  y: number;
}

function featureOf(p: SnapshotProtocol, asOf: string): Feature {
  const age = ageDays(asOf, p.listed_at);
  const g = growthTerm(p.change_7d);
  const micro = p.tvl_usd < MODEL_CONSTANTS.tvl_floor;
  return {
    p,
    age,
    growth: g.growth,
    spike: g.spike,
    missing_growth: g.missing,
    micro,
    log_tvl: LN(Math.max(p.tvl_usd, MODEL_CONSTANTS.tvl_floor)),
    log_age: age === null ? 0 : LN(Math.max(age, 1)),
    log_chains: LN(Math.max(p.chains.length, 1)),
    sector: sectorOf(p.category),
    family: familyKey(p.slug),
  };
}

/** The five columns of the design matrix. */
function design(f: Feature): number[] {
  return [1, f.log_tvl, f.growth, f.log_age, f.log_chains];
}

function dot(a: number[], b: number[]): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) n += a[i]! * b[i]!;
  return n;
}

/** Solve A x = b by Gaussian elimination with partial pivoting (A is 5x5 here). */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(m[row]![col]!) > Math.abs(m[pivot]![col]!)) pivot = row;
    if (Math.abs(m[pivot]![col]!) < 1e-12) {
      m[col]![col] = m[col]![col]! + 1e-9;
    } else if (pivot !== col) {
      const t = m[col]!;
      m[col] = m[pivot]!;
      m[pivot] = t;
    }
    const p = m[col]![col]!;
    for (let j = col; j <= n; j++) m[col]![j] = m[col]![j]! / p;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = m[row]![col]!;
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) m[row]![j] = m[row]![j]! - factor * m[col]![j]!;
    }
  }
  return m.map((row) => row[n]!);
}

/** OLS via normal equations: ln(mcap) on the five columns. */
function fitOls(rows: CalibrationRow[]): number[] {
  const k = 5;
  const ata = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const aty = new Array<number>(k).fill(0);
  for (const r of rows) {
    const x = design(r);
    for (let i = 0; i < k; i++) {
      aty[i] += x[i]! * r.y;
      for (let j = 0; j < k; j++) ata[i]![j] += x[i]! * x[j]!;
    }
  }
  for (let i = 0; i < k; i++) ata[i]![i] += 1e-8;
  return solveLinear(ata, aty);
}

function predictLog(coef: number[], f: Feature): number {
  return dot(coef, design(f));
}

/** A listed protocol group after version-family consolidation: TVLs and market caps summed. */
interface FamilyPeer {
  family: string;
  sector: Sector;
  category: string | null;
  tvl: number;
  mcap: number;
  residual: number;
  multiple: number;
}

/** Consolidate listed rows into one peer per version family. */
function familyPeers(rows: (CalibrationRow & { residual: number })[]): FamilyPeer[] {
  const groups = new Map<string, (CalibrationRow & { residual: number })[]>();
  for (const r of rows) {
    const list = groups.get(r.family);
    if (list === undefined) groups.set(r.family, [r]);
    else list.push(r);
  }
  const out: FamilyPeer[] = [];
  for (const [family, members] of groups) {
    let tvl = 0;
    let mcap = 0;
    let weighted = 0;
    let biggest = members[0]!;
    for (const m of members) {
      tvl += m.p.tvl_usd;
      mcap += m.p.mcap_usd ?? 0;
      weighted += m.residual * Math.max(m.p.mcap_usd ?? 0, 1);
      if ((m.p.mcap_usd ?? 0) > (biggest.p.mcap_usd ?? 0)) biggest = m;
    }
    const residual = mcap > 0 ? weighted / mcap : members.reduce((n, m) => n + m.residual, 0) / members.length;
    out.push({
      family,
      sector: biggest.sector,
      category: biggest.p.category,
      tvl,
      mcap,
      residual,
      multiple: tvl > 0 ? mcap / tvl : 0,
    });
  }
  return out;
}

/** A sorted copy and its quantile (linear interpolation, the usual type-7 definition). */
function quantile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * (p / 100);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

/** The winsor and band limits, from listed peers at run time. */
interface Limits {
  adj_low: number;
  adj_high: number;
  mult_low: number;
  mult_high: number;
}

function limitsOf(peers: FamilyPeer[]): Limits {
  const logMults = peers.map((p) => LN(Math.max(p.multiple, 1e-9)));
  const mults = peers.map((p) => p.multiple).filter((m) => m > 0);
  return {
    adj_low: quantile(logMults, MODEL_CONSTANTS.winsor_low_pct),
    adj_high: quantile(logMults, MODEL_CONSTANTS.winsor_high_pct),
    mult_low: quantile(mults, MODEL_CONSTANTS.band_low_pct),
    mult_high: quantile(mults, MODEL_CONSTANTS.band_high_pct),
  };
}

/** The residual adjustment one protocol gets, and the peer count that produced it. */
interface Adjustment {
  adjustment: number;
  n: number;
  basis: 'category' | 'sector' | 'none';
  category_mean: number;
  category_n: number;
  sector_mean: number;
  sector_n: number;
}

function meanOf(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((n, v) => n + v, 0) / values.length;
}

function adjustmentFor(f: Feature, peers: FamilyPeer[], limits: Limits): Adjustment {
  const cat = peers.filter((p) => p.sector === f.sector && p.category === f.p.category);
  const sec = peers.filter((p) => p.sector === f.sector);
  const category_mean = meanOf(cat.map((p) => p.residual));
  const sector_mean = meanOf(sec.map((p) => p.residual));
  let adjustment = 0;
  let n = 0;
  let basis: Adjustment['basis'] = 'none';
  if (cat.length >= 3 && Math.abs(category_mean) > 1e-9) {
    adjustment = (category_mean * cat.length) / (cat.length + MODEL_CONSTANTS.shrink_k);
    n = cat.length;
    basis = 'category';
  } else if (sec.length > 0 && Math.abs(sector_mean) > 1e-9) {
    adjustment = (sector_mean * sec.length) / (sec.length + MODEL_CONSTANTS.shrink_k);
    n = sec.length;
    basis = 'sector';
  }
  return {
    adjustment: clamp(adjustment, limits.adj_low, limits.adj_high),
    n,
    basis,
    category_mean,
    category_n: cat.length,
    sector_mean,
    sector_n: sec.length,
  };
}

/** A scored feature: the log prediction, the applied adjustment, and the interval. */
interface Scored {
  log_base: number;
  log_pred: number;
  adjustment: Adjustment;
  multiple: number;
  p50: number;
  p25: number;
  p75: number;
}

function score(f: Feature, coef: number[], peers: FamilyPeer[], limits: Limits, residualStd: number): Scored {
  const log_base = predictLog(coef, f);
  const adjustment = adjustmentFor(f, peers, limits);
  const log_pred = log_base + adjustment.adjustment;
  const tvl = Math.max(f.p.tvl_usd, 1);
  const multiple = clamp(EXP(log_pred) / tvl, limits.mult_low, limits.mult_high);
  const p50 = Math.max(1, tvl * multiple);
  const sLocal = residualStd * Math.sqrt(1 + 4 / (adjustment.n + 4));
  const p25 = Math.max(1, clamp(EXP(log_pred - MODEL_CONSTANTS.p25_z * sLocal), tvl * limits.mult_low, tvl * limits.mult_high));
  const p75 = Math.max(p25, clamp(EXP(log_pred + MODEL_CONSTANTS.p25_z * sLocal), tvl * limits.mult_low, tvl * limits.mult_high));
  return { log_base, log_pred, adjustment, multiple, p50, p25, p75 };
}

/** Average ranks, so Spearman is defined with ties. */
function ranksOf(values: number[]): number[] {
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<number>(values.length).fill(0);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]!.v === order[i]!.v) j++;
    const rank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[order[k]!.i] = rank;
    i = j + 1;
  }
  return out;
}

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  if (n === 0) return 0;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i]! - ma;
    const y = b[i]! - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
}

/** Spearman's rank correlation. */
function spearman(a: number[], b: number[]): number {
  return pearson(ranksOf(a), ranksOf(b));
}

/** Median of a numeric list. */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1]! + s[mid]!) / 2 : s[mid]!;
}

/** The leave-one-out validation and the residual spread the intervals use. */
interface Validation {
  spearman: number;
  median_ape_pct: number;
  residual_std: number;
  residuals: { family: string; residual: number }[];
}

function validate(rows: CalibrationRow[], s0: number): Validation {
  const predictions: number[] = [];
  const actual: number[] = [];
  const residuals: { family: string; residual: number }[] = [];
  for (const holdout of rows) {
    // Strict leave-one-out: only the holdout record is removed from the fold. Its listed siblings stay,
    // as they would in production, and the family peer for them is rebuilt without the holdout.
    const train = rows.filter((r) => r.p.slug !== holdout.p.slug);
    if (train.length < 10) {
      predictions.push(holdout.p.mcap_usd ?? 1);
      actual.push(holdout.p.mcap_usd ?? 1);
      residuals.push({ family: holdout.family, residual: 0 });
      continue;
    }
    const coef = fitOls(train);
    const trainWithResidual = train.map((r) => ({ ...r, residual: r.y - predictLog(coef, r) }));
    const peers = familyPeers(trainWithResidual);
    const limits = limitsOf(peers);
    const scored = score(holdout, coef, peers, limits, s0);
    const pred = Math.max(1, scored.p50);
    const real = holdout.p.mcap_usd ?? 1;
    predictions.push(pred);
    actual.push(real);
    residuals.push({ family: holdout.family, residual: LN(real) - LN(pred) });
  }
  const ape = predictions.map((p, i) => Math.abs(p - actual[i]!) / Math.max(actual[i]!, 1));
  const variance = residuals.reduce((s, r) => s + r.residual * r.residual, 0) / Math.max(residuals.length - 1, 1);
  return {
    spearman: spearman(predictions, actual),
    median_ape_pct: median(ape) * 100,
    residual_std: Math.sqrt(variance),
    residuals,
  };
}

/** Up to three listed peers nearest in log TVL, from the same category when there are three peers, else the sector. */
function peerComps(f: Feature, rows: CalibrationRow[], adjustment: Adjustment): PeerComp[] {
  const sameCategory = adjustment.basis === 'category';
  const pool = rows.filter((r) => r.family !== f.family && (sameCategory ? r.p.category === f.p.category : r.sector === f.sector));
  const sorted = pool
    .map((r) => ({ r, distance: Math.abs(LN(Math.max(r.p.tvl_usd, 1)) - LN(Math.max(f.p.tvl_usd, 1))) }))
    .sort((a, b) => a.distance - b.distance || (a.r.p.slug < b.r.p.slug ? -1 : 1));
  const seen = new Set<string>();
  const out: PeerComp[] = [];
  for (const { r } of sorted) {
    if (seen.has(r.family)) continue;
    seen.add(r.family);
    out.push({
      slug: r.p.slug,
      name: r.p.name,
      mcap_usd: r.p.mcap_usd ?? 0,
      tvl_usd: r.p.tvl_usd,
      multiple: r.p.tvl_usd > 0 ? Math.round(((r.p.mcap_usd ?? 0) / r.p.tvl_usd) * 1e4) / 1e4 : 0,
    });
    if (out.length === 3) break;
  }
  return out;
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** Build the ranked board and every validation figure the dashboard states. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const asOf = snapshot.as_of;
  const all = snapshot.protocols.map((p) => featureOf(p, asOf));
  // 144 records carry an mcap. Sixteen carry 0 or -1, which has no log; they are listed records but
  // cannot enter a log-space fit, so they are set aside and counted in the hygiene panel. The fit and
  // every peer statistic use the 128 positive market caps.
  const listedRecords = snapshot.protocols.filter((p) => p.mcap_usd !== null);
  const nonpositive = listedRecords.filter((p) => (p.mcap_usd as number) <= 0);
  const calibration: CalibrationRow[] = all
    .filter((f) => f.p.mcap_usd !== null && f.p.mcap_usd > 0)
    .map((f) => ({ ...f, y: LN(f.p.mcap_usd as number) }));

  const coefficient = fitOls(calibration);

  // A first residual spread, used only to size the LOO interval step; the reported s is the LOO one.
  const firstResidual = calibration.map((r) => r.y - predictLog(coefficient, r));
  const firstS = Math.sqrt(firstResidual.reduce((s, r) => s + r * r, 0) / Math.max(firstResidual.length - 1, 1));
  const validation = validate(calibration, firstS);

  const withResidual = calibration.map((r) => ({ ...r, residual: r.y - predictLog(coefficient, r) }));
  const peers = familyPeers(withResidual);
  const limits = limitsOf(peers);
  const residualStd = validation.residual_std;

  // Version-family membership over every protocol, for the detail view's note.
  const families = new Map<string, SnapshotProtocol[]>();
  for (const p of snapshot.protocols) {
    const key = familyKey(p.slug);
    const list = families.get(key);
    if (list === undefined) families.set(key, [p]);
    else list.push(p);
  }

  const boardProtocols = snapshot.protocols.filter((p) => p.mcap_usd === null);
  const scoredRows = boardProtocols.map((p) => {
    const f = all.find((x) => x.p.slug === p.slug)!;
    const scored = score(f, coefficient, peers, limits, residualStd);
    const implied = Math.max(1, Math.round(scored.p50));
    const p25 = Math.max(1, Math.min(implied, Math.round(scored.p25)));
    const p75 = Math.max(implied, Math.round(scored.p75));
    const chain = p.chains[0] ?? 'an unnamed chain';
    const plan = planFor(p.name, chain, p.chains, f.sector);
    const ev = evMatrix(plan, p.tvl_usd, implied);
    const siblings = (families.get(f.family) ?? []).filter((s) => s.slug !== p.slug).map((s) => s.name);
    const flags: string[] = [];
    if (f.micro) flags.push('micro_tvl');
    if (f.spike) flags.push('spike_suspect');
    if (f.missing_growth) flags.push('null_growth');
    if (siblings.length > 0) flags.push('family_member');
    if (p.gecko_id !== null || p.symbol !== null) flags.push('token_recorded');
    if (f.age === null) flags.push('missing_age');
    const tier = gasTierFor(chain);
    return {
      p,
      f,
      scored,
      implied,
      p25,
      p75,
      plan,
      ev,
      siblings,
      flags,
      tier,
      efficiency: farmEfficiency(plan, p.tvl_usd, implied),
    };
  });

  scoredRows.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  const board: BoardRow[] = scoredRows.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    sector: s.f.sector,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: null,
    listed_at: s.p.listed_at,
    age_days: s.f.age,
    token_status: s.p.gecko_id === null && s.p.symbol === null ? 'pre-token' : 'token recorded, no mcap',
    launch_candidate: isLaunchCandidate(s.p),
    implied_value_usd: s.implied,
    value_p25: s.p25,
    value_p75: s.p75,
    n_peers: s.scored.adjustment.n,
    peer_comps: peerComps(s.f, calibration, s.scored.adjustment),
    farm_steps: s.plan.steps.map((step) => step.text),
    ev: s.ev,
    farm_efficiency: s.efficiency,
    hygiene_flags: s.flags,
    family: s.f.family,
    family_note: s.siblings.length > 0 ? `Version family ${s.f.family}: ${s.siblings.length} other record${s.siblings.length === 1 ? '' : 's'} share this family key and are consolidated for peer stats. Siblings: ${s.siblings.slice(0, 6).join(', ')}${s.siblings.length > 6 ? ', …' : ''}.` : null,
    primary_chain: s.plan.primary_chain,
    gas_tier: s.plan.gas_tier.label,
    gas_per_action: s.plan.gas_tier.gas_usd,
    onchain_actions: s.plan.action_count,
    model: {
      log_tvl: Math.round(s.f.log_tvl * 1e6) / 1e6,
      growth_used: Math.round(s.f.growth * 1e6) / 1e6,
      age_term: Math.round(s.f.log_age * 1e6) / 1e6,
      chains_term: Math.round(s.f.log_chains * 1e6) / 1e6,
      category_adjustment: Math.round(s.scored.adjustment.category_mean * 1e6) / 1e6,
      sector_adjustment: Math.round(s.scored.adjustment.sector_mean * 1e6) / 1e6,
      adjustment_basis: s.scored.adjustment.basis,
      predicted_log_multiple: Math.round(LN(Math.max(s.scored.multiple, 1e-9)) * 1e6) / 1e6,
      implied_multiple: Math.round(s.scored.multiple * 1e4) / 1e4,
    },
  }));

  const live: LiveRow[] = calibration
    .map((r) => ({
      slug: r.p.slug,
      name: r.p.name,
      category: r.p.category,
      sector: r.sector,
      chains: r.p.chains,
      tvl_usd: r.p.tvl_usd,
      mcap_usd: r.p.mcap_usd as number,
      change_7d: r.p.change_7d,
      multiple: r.p.tvl_usd > 0 ? Math.round(((r.p.mcap_usd as number) / r.p.tvl_usd) * 1e4) / 1e4 : 0,
    }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd);

  const sectorCounts: Record<string, number> = {};
  for (const s of SECTORS) sectorCounts[s] = 0;
  for (const r of board) sectorCounts[r.sector] = (sectorCounts[r.sector] ?? 0) + 1;

  const hygiene: HygieneCounts = {
    nonpositive_mcap: nonpositive.length,
    micro_tvl: board.filter((r) => r.hygiene_flags.includes('micro_tvl')).length,
    tvl_floor_applied: board.filter((r) => r.tvl_usd < MODEL_CONSTANTS.tvl_floor).length,
    spike_suspect: board.filter((r) => r.hygiene_flags.includes('spike_suspect')).length,
    null_growth: board.filter((r) => r.hygiene_flags.includes('null_growth')).length,
    family_members: board.filter((r) => r.hygiene_flags.includes('family_member')).length,
    token_recorded_no_mcap: board.filter((r) => r.hygiene_flags.includes('token_recorded')).length,
    missing_age: board.filter((r) => r.hygiene_flags.includes('missing_age')).length,
  };

  const metrics: ModelMetrics = {
    n_listed_records: listedRecords.length,
    n_calibration: calibration.length,
    n_nonpositive_mcap: nonpositive.length,
    n_board: board.length,
    n_launch_candidates: board.filter((r) => r.launch_candidate).length,
    n_watchlist: snapshot.watchlist.length,
    loo_spearman: Math.round(validation.spearman * 1e4) / 1e4,
    median_ape_pct: Math.round(validation.median_ape_pct * 100) / 100,
    residual_std: Math.round(validation.residual_std * 1e4) / 1e4,
    mult_band_low: Math.round(limits.mult_low * 1e4) / 1e4,
    mult_band_high: Math.round(limits.mult_high * 1e4) / 1e4,
    coefficients: {
      intercept: Math.round(coefficient[0]! * 1e4) / 1e4,
      log_tvl: Math.round(coefficient[1]! * 1e4) / 1e4,
      growth: Math.round(coefficient[2]! * 1e4) / 1e4,
      log_age: Math.round(coefficient[3]! * 1e4) / 1e4,
      log_chains: Math.round(coefficient[4]! * 1e4) / 1e4,
    },
    sector_counts: sectorCounts,
  };

  return {
    board,
    radar: {
      as_of: snapshot.as_of,
      source: snapshot.source,
      floor_usd: snapshot.floor_usd,
      model_version: MODEL_VERSION,
      metrics,
      hygiene,
      sectors: SECTORS,
      watchlist: snapshot.watchlist,
      rows: board,
      live,
    },
  };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
