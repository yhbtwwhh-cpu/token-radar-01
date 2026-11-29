// The token radar's model, v3: a robust, shrunk, interval-valued estimate of what a pre-token
// protocol's token would be worth if its record stayed as it is.
//
// Board definition (the radar's true launch radar):
//   start from the 614 records whose mcap_usd is null, keep the 40 watchlist slugs unconditionally,
//   then remove, in this order: (a) records that already carry a token (gecko_id or symbol), (b) CEX
//   category, (c) Bridge category, every record of it, (d) official/canonical bridges and wrapped or
//   staked asset representations, and (e) any record whose version family already has a token recorded.
//   The result is the genuine pre-token candidate board; every excluded record is counted and named in
//   the Exclusion Audit. Rule (c) is a pure category rule with no slug list: Bridge is a distribution
//   rail, not a protocol the snapshot can value, so no Bridge record belongs on a launch radar.
//
//   Rule (c) is deliberately scoped to the BOARD only. The 115-record training set is untouched: its job
//   is to learn the market-cap ~ TVL mapping of protocols that have already issued, and listed Bridge
//   protocols are legitimate samples of that mapping. Dropping them from training would bias the model.
//
// The valuation regression never sees change_7d. That field is carried as a standalone seven-day
// momentum tag on every row and in the detail view; it does not enter any fit, prediction or interval.
//
// Training-set cleaning (the 128 positive-mcap listed records): 16 records carry mcap 0 or -1 and have
// no logarithm (set aside, not training); of the 128, 9 CEX-category tokens are removed (their value is
// driven by volume, not TVL), 0 records sit below the $1M training TVL floor (the snapshot's own floor
// is $5M), and 4 records beyond the P1/P99 band of log(mcap/TVL) are excluded as poison pills. The
// cleaned training set is 115 records. Every count is disclosed in the Data Hygiene panel.
//
// Fit: Huber IRLS in log space (k = 1.345, MAD scale), Node standard library only. The shipped arm's
// design is ln(mcap) ~ b0 + b1*ln(max(TVL, 10000)) + b2*ln(max(age_days, 1)) + b3*ln(chains), with the
// hierarchical empirical-Bayes residual adjustment in one place: the mean log residual per category
// within sector through n/(n+4), falling back to the sector through n_sector/(n_sector+4) below three
// category peers. Version families are consolidated for peer statistics. The applied adjustment is
// winsorized to the [P2.5, P97.5] log-multiple range and every implied multiple is clamped to the
// observed [P1, P99] band, both computed at run time.
//
// Validation is strict leave-one-out: every fold refits the whole pipeline from scratch on the training
// records that remain, including the shrinkage and the runtime bands. Four arms are scored on the same
// 115 cleaned records with LOO Spearman rho and LOO median absolute percentage error; the arm with the
// lowest MedAE ships (Spearman breaks a tie). Arm 4 is the v2 recipe (change_7d, OLS, uncleaned) kept
// as a reference only.
//
// Intervals: P25/P75 are the empirical 25th/75th percentiles of the winning arm's LOO log residuals,
// widened for thin peer groups by sqrt(1 + 4/(n_peers + 4)). No normal-SD interval is used.

import {
  evMatrix,
  farmEfficiency,
  gasTierFor,
  planFor,
  recommendedChainFor,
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
  momentum_tag: string;
  mcap_usd: null;
  listed_at: string | null;
  age_days: number | null;
  token_status: 'pre-token';
  watchlist: boolean;
  implied_value_usd: number;
  value_p25: number;
  value_p75: number;
  n_peers: number;
  peer_comps: PeerComp[];
  farm_steps: string[];
  farm_cost_usd: number;
  farm_minutes: number;
  ev: EvTier[];
  farm_efficiency: { net_usd: number; gas_drag: number; gas_usd: number; expected_usd: number };
  hygiene_flags: string[];
  family: string;
  family_note: string | null;
  primary_chain: string;
  recommended_chain: string;
  first_chain: string;
  route_chain_count: number;
  route_savings_usd: number;
  gas_tier: string;
  gas_per_action: number;
  onchain_actions: number;
  model: {
    log_tvl: number;
    log_age: number;
    log_chains: number;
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

/** One arm of the strict-LOO ablation. */
export interface AblationArm {
  id: number;
  name: string;
  features: string;
  fit: string;
  cleaning: string;
  n_eval: number;
  spearman: number;
  median_ape_pct: number;
}

/** One point of the LOO calibration scatter (all 128 positive-mcap records). */
export interface CalibrationPoint {
  slug: string;
  actual: number;
  predicted: number;
  in_training: boolean;
}

/** The real validation numbers baked into the dashboard at build time. */
export interface ModelMetrics {
  n_listed_records: number;
  n_calibration: number;
  n_nonpositive_mcap: number;
  n_training: number;
  n_eval: number;
  n_cex_removed: number;
  n_tiny_tvl_removed: number;
  n_outliers_removed: number;
  train_tvl_floor: number;
  outlier_band_low: number;
  outlier_band_high: number;
  n_board: number;
  n_watchlist: number;
  n_watchlist_covered: number;
  winning_arm: number;
  model_kind: 'robust_loglinear' | 'category_median';
  loo_spearman: number;
  median_ape_pct: number;
  loo_residual_q25: number;
  loo_residual_q75: number;
  mult_band_low: number;
  mult_band_high: number;
  coefficients: { intercept: number; log_tvl: number; log_age: number; log_chains: number };
  sector_counts: Record<string, number>;
}

/** How many protocols each data-hygiene rule caught, and what was done. */
export interface HygieneCounts {
  nonpositive_mcap: number;
  cex_removed_training: number;
  tiny_tvl_removed_training: number;
  outliers_removed_training: number;
  training_records: number;
  micro_tvl: number;
  family_members: number;
  missing_age: number;
  null_momentum: number;
}

/** One rule of the Exclusion Audit. */
export interface ExclusionRule {
  key: string;
  label: string;
  action: string;
  count: number;
  examples: string[];
}

/** The Exclusion Audit: every no-mcap record that is not a genuine candidate, by rule. */
export interface ExclusionAudit {
  snapshot_protocols: number;
  listed_traded: number;
  no_mcap: number;
  rules: ExclusionRule[];
  excluded_total: number;
  candidates: number;
  watchlist_size: number;
  watchlist_covered: number;
  watchlist_overrides: number;
  summary: string;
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
  audit: ExclusionAudit;
  ablation: AblationArm[];
  calibration: CalibrationPoint[];
  /** Cleaned training records per category: the peer sample the shrinkage reads. */
  category_counts: Record<string, number>;
}

/** The model's version label. */
export const MODEL_VERSION = 'radar-3 robust';

/** Planning assumptions and the model's fixed constants, stated in the dashboard. */
export const MODEL_CONSTANTS = {
  tvl_floor: 10_000,
  train_tvl_floor: 1_000_000,
  shrink_k: 4,
  huber_k: 1.345,
  winsor_low_pct: 2.5,
  winsor_high_pct: 97.5,
  band_low_pct: 1,
  band_high_pct: 99,
  outlier_low_pct: 1,
  outlier_high_pct: 99,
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

/** Whether the protocol's DefiLlama record carries a token at all. */
export function hasTokenRecord(p: SnapshotProtocol): boolean {
  return p.gecko_id !== null || p.symbol !== null;
}

/** Whether the protocol's DefiLlama record names no token at all (the watchlist's own test). */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** A wrapped or bridged representation: WBTC, sBTC, USDT0, wTAO and their kin. */
const WRAPPED_OR_BRIDGED = /\bwrapped\b|\bbitcoin\b|btc|usdt0|wtao|usde|weth|steth|wsteth|reth|cbbtc|cbeth|meth|tbtc|fbtc|sbtc|xbtc|bgbtc|wbeth|rseth|ezeth|susde|sfrxeth/i;
/** The watchlist's own name tests: a whole word wrapped/staked/staking, or an exchange's name first. */
const STAKED_OR_WRAPPED_NAME = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/**
 * Official/canonical bridges and wrapped, staked or bridged asset representations, the launch radar's
 * rule (d). A name that says wrapped/staked/staking, or that begins with an exchange's name, is a
 * representation of an asset that already trades wherever its category sits (Binance Staked ETH,
 * Coinbase Wrapped Staked ETH, a staking vault). A Canonical Bridge is the chain's own official bridge
 * by DefiLlama's category. Under rule (c) the whole Bridge category is already off the board, so this
 * function is what catches the remaining representations outside that category; the Bridge-category
 * branch is kept as a defensive guard for other snapshots. The rule is stated here in code and in the
 * audit panel; no slug is ever listed here as an exclusion.
 */
export function isOfficialBridgeOrWrapped(p: SnapshotProtocol): boolean {
  if (STAKED_OR_WRAPPED_NAME.test(p.name) || STAKED_OR_WRAPPED_NAME.test(p.slug)) return true;
  if (EXCHANGE_NAME.test(p.name)) return true;
  if (p.category === 'Canonical Bridge') return true;
  if (p.category !== 'Bridge') return false;
  if (WRAPPED_OR_BRIDGED.test(p.name) || WRAPPED_OR_BRIDGED.test(p.slug)) return true;
  if (/\bbridge\b/i.test(p.name) || /(^|-)bridge($|-)/i.test(p.slug)) return true;
  if (/txbridge|suibridge|gateway/i.test(p.slug)) return true;
  return false;
}

/** A standalone seven-day momentum label; never a model term. */
export function momentumTag(change: number | null): string {
  if (change === null || !Number.isFinite(change)) return '7d n/a';
  const arrow = change > 0.5 ? '▲' : change < -0.5 ? '▼' : '→';
  const sign = change > 0 ? '+' : '';
  return `7d ${arrow} ${sign}${change.toFixed(2)}%`;
}

/** One protocol's model features. */
interface Feature {
  p: SnapshotProtocol;
  age: number | null;
  micro: boolean;
  log_tvl: number;
  log_age: number;
  log_chains: number;
  sector: Sector;
  family: string;
  momentum: string;
}

/** A calibration row: features plus the recorded log market cap the fit learns from. */
interface CalibrationRow extends Feature {
  y: number;
}

function featureOf(p: SnapshotProtocol, asOf: string): Feature {
  const age = ageDays(asOf, p.listed_at);
  return {
    p,
    age,
    micro: p.tvl_usd < MODEL_CONSTANTS.tvl_floor,
    log_tvl: LN(Math.max(p.tvl_usd, MODEL_CONSTANTS.tvl_floor)),
    log_age: age === null ? 0 : LN(Math.max(age, 1)),
    log_chains: LN(Math.max(p.chains.length, 1)),
    sector: sectorOf(p.category),
    family: familyKey(p.slug),
    momentum: momentumTag(p.change_7d),
  };
}

/** The design columns of an ablation arm. Arm 1 has no linear design. */
function designFor(arm: number, f: Feature): number[] {
  if (arm === 2) return [1, f.log_tvl];
  if (arm === 4) {
    const raw = f.p.change_7d === null ? 0 : f.p.change_7d / 100;
    const growth = raw < -0.5 || raw > 1 ? 0 : raw;
    return [1, f.log_tvl, growth, f.log_age, f.log_chains];
  }
  return [1, f.log_tvl, f.log_age, f.log_chains];
}

function dot(a: number[], b: number[]): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) n += a[i]! * b[i]!;
  return n;
}

/** Solve A x = b by Gaussian elimination with partial pivoting (the matrices here are at most 5x5). */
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

/** Weighted least squares via the normal equations; `weights` of null means plain OLS. */
function fitWeighted(rows: CalibrationRow[], design: (f: Feature) => number[], weights: number[] | null): number[] {
  const k = design(rows[0]!).length;
  const ata = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const aty = new Array<number>(k).fill(0);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const x = design(r);
    const w = weights === null ? 1 : weights[i]!;
    for (let a = 0; a < k; a++) {
      aty[a] += w * x[a]! * r.y;
      for (let b = 0; b < k; b++) ata[a]![b] += w * x[a]! * x[b]!;
    }
  }
  for (let i = 0; i < k; i++) ata[i]![i] += 1e-8;
  return solveLinear(ata, aty);
}

function predictLog(coef: number[], design: (f: Feature) => number[], f: Feature): number {
  return dot(coef, design(f));
}

/** Huber IRLS: down-weight residuals beyond k scaled MADs, refit weighted least squares to convergence. */
function fitHuber(rows: CalibrationRow[], design: (f: Feature) => number[], k = MODEL_CONSTANTS.huber_k): number[] {
  let coef = fitWeighted(rows, design, null);
  for (let iter = 0; iter < 60; iter++) {
    const res = rows.map((r) => r.y - predictLog(coef, design, r));
    const abs = res.map((v) => Math.abs(v)).sort((a, b) => a - b);
    const mad = abs.length === 0 ? 0 : abs[Math.floor(abs.length / 2)]!;
    const scale = Math.max(1e-6, 1.4826 * mad);
    const weights = res.map((v) => {
      const a = Math.abs(v);
      return a <= k * scale ? 1 : (k * scale) / a;
    });
    const next = fitWeighted(rows, design, weights);
    let diff = 0;
    for (let i = 0; i < coef.length; i++) diff += Math.abs(next[i]! - coef[i]!);
    coef = next;
    if (diff < 1e-10) break;
  }
  return coef;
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
function familyPeers(rows: CalibrationRow[], coef: number[], design: (f: Feature) => number[]): FamilyPeer[] {
  const groups = new Map<string, { row: CalibrationRow; residual: number }[]>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const residual = r.y - predictLog(coef, design, r);
    const list = groups.get(r.family);
    if (list === undefined) groups.set(r.family, [{ row: r, residual }]);
    else list.push({ row: r, residual });
  }
  const out: FamilyPeer[] = [];
  for (const [family, members] of groups) {
    let tvl = 0;
    let mcap = 0;
    let weighted = 0;
    let biggest = members[0]!;
    for (const m of members) {
      const mcapUsd = m.row.p.mcap_usd ?? 0;
      tvl += m.row.p.tvl_usd;
      mcap += mcapUsd;
      weighted += m.residual * Math.max(mcapUsd, 1);
      if (mcapUsd > (biggest.row.p.mcap_usd ?? 0)) biggest = m;
    }
    const residual = mcap > 0 ? weighted / mcap : members.reduce((n, m) => n + m.residual, 0) / members.length;
    out.push({
      family,
      sector: biggest.row.sector,
      category: biggest.row.p.category,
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

/** The winsor and band limits, from training peers at run time. */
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

/** The cleaned training set and the counts the Data Hygiene panel discloses. */
interface Cleaning {
  rows: CalibrationRow[];
  cex_removed: number;
  tiny_tvl_removed: number;
  outliers_removed: number;
  outlier_slugs: string[];
  band_low: number;
  band_high: number;
}

/**
 * Clean the positive-mcap records: remove CEX tokens, then records below the training TVL floor, then
 * the P1/P99 log(mcap/TVL) outliers (excluded, not winsorized). The band is fixed on the remaining
 * records and disclosed; every fold then refits on the cleaned rows it is given.
 */
function cleanTraining(positive: CalibrationRow[]): Cleaning {
  const cex = positive.filter((r) => r.p.category === 'CEX');
  const afterCex = positive.filter((r) => r.p.category !== 'CEX');
  const tiny = afterCex.filter((r) => r.p.tvl_usd < MODEL_CONSTANTS.train_tvl_floor);
  const afterTiny = afterCex.filter((r) => r.p.tvl_usd >= MODEL_CONSTANTS.train_tvl_floor);
  const logMults = afterTiny.map((r) => LN(Math.max(r.p.mcap_usd ?? 1, 1) / Math.max(r.p.tvl_usd, 1)));
  const low = quantile(logMults, MODEL_CONSTANTS.outlier_low_pct);
  const high = quantile(logMults, MODEL_CONSTANTS.outlier_high_pct);
  const outliers = afterTiny.filter((r) => {
    const m = LN(Math.max(r.p.mcap_usd ?? 1, 1) / Math.max(r.p.tvl_usd, 1));
    return m < low || m > high;
  });
  const outSlugs = new Set(outliers.map((r) => r.p.slug));
  return {
    rows: afterTiny.filter((r) => !outSlugs.has(r.p.slug)),
    cex_removed: cex.length,
    tiny_tvl_removed: tiny.length,
    outliers_removed: outliers.length,
    outlier_slugs: outliers.map((r) => r.p.slug),
    band_low: EXP(low),
    band_high: EXP(high),
  };
}

/** A prediction from one arm: the point estimate and the peer count behind it. */
interface Prediction {
  p50: number;
  log_pred: number;
  n: number;
}

/** The category-median baseline: median multiple of category peers, else sector, else all cleaned peers. */
function categoryMedian(f: Feature, peers: FamilyPeer[]): { multiple: number; n: number } {
  const cat = peers.filter((p) => p.sector === f.sector && p.category === f.p.category).map((p) => p.multiple);
  const sec = peers.filter((p) => p.sector === f.sector).map((p) => p.multiple);
  const allm = peers.map((p) => p.multiple).filter((m) => m > 0);
  if (cat.length >= 3) return { multiple: median(cat), n: cat.length };
  if (sec.length >= 3) return { multiple: median(sec), n: sec.length };
  return { multiple: median(allm), n: allm.length };
}

/** Fit one arm on its training rows and predict a holdout. Every call is a fresh fold. */
function predictWith(arm: number, f: Feature, train: CalibrationRow[]): Prediction {
  if (arm === 1) {
    const peers = familyPeers(train, [0], () => [0]);
    const { multiple, n } = categoryMedian(f, peers);
    const p50 = Math.max(1, f.p.tvl_usd * multiple);
    return { p50, log_pred: LN(p50), n };
  }
  const design = (x: Feature): number[] => designFor(arm, x);
  const coef = arm === 4 ? fitWeighted(train, design, null) : fitHuber(train, design);
  const peers = familyPeers(train, coef, design);
  const limits = limitsOf(peers);
  const base = predictLog(coef, design, f);
  const adjustment = adjustmentFor(f, peers, limits);
  const tvl = Math.max(f.p.tvl_usd, 1);
  const multiple = clamp(EXP(base + adjustment.adjustment) / tvl, limits.mult_low, limits.mult_high);
  const logPred = LN(Math.max(1, tvl * multiple));
  return { p50: EXP(logPred), log_pred: logPred, n: adjustment.n };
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

/** The strict-LOO result of one arm. */
interface ArmRun {
  id: number;
  predictions: number[];
  actuals: number[];
  residuals: number[];
  spearman: number;
  median_ape_pct: number;
}

/** Score one arm under strict LOO on the common cleaned evaluation set. */
function evaluateArm(arm: number, evalRows: CalibrationRow[], cleaned: CalibrationRow[], allPositive: CalibrationRow[]): ArmRun {
  const predictions: number[] = [];
  const actuals: number[] = [];
  for (const holdout of evalRows) {
    const pool = arm === 4 ? allPositive : cleaned;
    const train = pool.filter((r) => r.p.slug !== holdout.p.slug);
    const { p50 } = predictWith(arm, holdout, train);
    predictions.push(p50);
    actuals.push(holdout.p.mcap_usd ?? 1);
  }
  const ape = predictions.map((p, i) => Math.abs(p - actuals[i]!) / Math.max(actuals[i]!, 1));
  const residuals = predictions.map((p, i) => LN(Math.max(actuals[i]!, 1)) - LN(Math.max(p, 1)));
  return {
    id: arm,
    predictions,
    actuals,
    residuals,
    spearman: spearman(predictions, actuals),
    median_ape_pct: median(ape) * 100,
  };
}

/** The four arm descriptions the dashboard and the audit panel state. */
const ARM_META: { id: number; name: string; features: string; fit: string; cleaning: string }[] = [
  { id: 1, name: 'Category-median multiples', features: 'category / sector median mcap/TVL', fit: 'empirical median', cleaning: 'cleaned peers' },
  { id: 2, name: 'ln(TVL) + shrinkage', features: 'ln TVL only', fit: 'Huber IRLS', cleaning: 'cleaned 115' },
  { id: 3, name: 'ln(TVL) + ln(age) + ln(chains) + shrinkage', features: 'ln TVL, ln age, ln chains', fit: 'Huber IRLS', cleaning: 'cleaned 115' },
  { id: 4, name: 'v2 reference (change_7d, OLS, uncleaned)', features: 'ln TVL, growth, ln age, ln chains', fit: 'OLS', cleaning: 'uncleaned 128' },
];

/** Up to three listed peers nearest in log TVL, from the same category when there are three peers, else the sector. */
function peerComps(f: Feature, rows: CalibrationRow[]): PeerComp[] {
  const categoryPool = rows.filter((r) => r.family !== f.family && r.p.category === f.p.category);
  const sectorPool = rows.filter((r) => r.family !== f.family && r.sector === f.sector);
  const pool = categoryPool.length >= 3 ? categoryPool : sectorPool.length >= 3 ? sectorPool : rows.filter((r) => r.family !== f.family);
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

/** The preferred named examples for each exclusion rule, when present in the snapshot. Display only. */
const EXAMPLE_SLUGS: Record<string, string[]> = {
  token_recorded_no_mcap: ['aave-v3', 'ethena-usde', 'layerzero-v2', 'binance-cex', 'arbitrum-bridge', 'connext'],
  cex_category: ['robinhood', 'bitfinex', 'bybit', 'kucoin', 'deribit'],
  bridge_category: ['ccip', 'unit', 'fassets', 'ring-few', 'wbtc', 'usdt0'],
  official_bridge_or_wrapped: ['binance-staked-eth', 'coinbase-wrapped-staked-eth', 'suibridge', 'polygon-zkevm-bridge', 'zksync-era-txbridge', 'scroll-bridge'],
  token_family: ['aave-v3', 'layerzero-v2', 'ethena-usde'],
};

/** Build the Exclusion Audit and the genuine pre-token candidate list. */
function classifyExclusions(snapshot: Snapshot): { candidates: SnapshotProtocol[]; audit: ExclusionAudit } {
  const watchlist = new Set(snapshot.watchlist);
  const familyHasToken = new Set<string>();
  for (const p of snapshot.protocols) {
    if (p.tvl_usd > 0 && (p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null)) {
      familyHasToken.add(familyKey(p.slug));
    }
  }
  const groups: Record<string, SnapshotProtocol[]> = {
    token_recorded_no_mcap: [],
    cex_category: [],
    bridge_category: [],
    official_bridge_or_wrapped: [],
    token_family: [],
  };
  const candidates: SnapshotProtocol[] = [];
  let watchlistOverrides = 0;
  for (const p of snapshot.protocols) {
    if (p.mcap_usd !== null) continue;
    const whitelisted = watchlist.has(p.slug);
    if (hasTokenRecord(p)) {
      if (whitelisted) {
        candidates.push(p);
        watchlistOverrides++;
      } else groups.token_recorded_no_mcap.push(p);
    } else if (p.category === 'CEX') {
      if (whitelisted) {
        candidates.push(p);
        watchlistOverrides++;
      } else groups.cex_category.push(p);
    } else if (p.category === 'Bridge') {
      if (whitelisted) {
        candidates.push(p);
        watchlistOverrides++;
      } else groups.bridge_category.push(p);
    } else if (isOfficialBridgeOrWrapped(p)) {
      if (whitelisted) {
        candidates.push(p);
        watchlistOverrides++;
      } else groups.official_bridge_or_wrapped.push(p);
    } else if (familyHasToken.has(familyKey(p.slug))) {
      if (whitelisted) {
        candidates.push(p);
        watchlistOverrides++;
      } else groups.token_family.push(p);
    } else {
      candidates.push(p);
    }
  }
  const meta = [
    ['token_recorded_no_mcap', 'Token already recorded (no mcap)', 'excluded: the record already carries a token'],
    ['cex_category', 'CEX category', 'excluded: exchange volume is not a launch signal'],
    ['bridge_category', 'Bridge category', 'excluded: a bridge is distribution infrastructure, not a pre-token protocol'],
    ['official_bridge_or_wrapped', 'Official bridges and wrapped/staked/bridged assets', 'excluded: the asset is a representation of a token that trades'],
    ['token_family', 'Version family with a token recorded', 'excluded: a sibling in the family already has a token'],
  ] as const;
  const rules: ExclusionRule[] = meta.map(([key, label, action]) => {
    const list = groups[key]!;
    const present = new Set(list.map((p) => p.slug));
    const preferred = (EXAMPLE_SLUGS[key] ?? []).filter((s) => present.has(s));
    const rest = list.map((p) => p.slug).filter((s) => preferred.indexOf(s) < 0);
    return { key, label, action, count: list.length, examples: [...preferred, ...rest].slice(0, 6) };
  });
  const excluded = rules.reduce((n, r) => n + r.count, 0);
  const noMcap = snapshot.protocols.filter((p) => p.mcap_usd === null).length;
  const listed = snapshot.protocols.length - noMcap;
  const covered = snapshot.watchlist.filter((slug) => candidates.some((p) => p.slug === slug)).length;
  const audit: ExclusionAudit = {
    snapshot_protocols: snapshot.protocols.length,
    listed_traded: listed,
    no_mcap: noMcap,
    rules,
    excluded_total: excluded,
    candidates: candidates.length,
    watchlist_size: snapshot.watchlist.length,
    watchlist_covered: covered,
    watchlist_overrides: watchlistOverrides,
    summary: `Of ${noMcap} no-market-cap records in the snapshot, we identified and excluded ${excluded} already-tokened protocols, CEXs, Bridge-category records and official bridges/wrapped assets so the radar ranks only genuine pre-token candidates.`,
  };
  return { candidates, audit };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100) return `the board holds only ${board.length} rows`;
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
    if (!Number.isSafeInteger(r.value_p25) || r.value_p25 <= 0) return `${r.slug} has P25 ${r.value_p25}`;
    if (!Number.isSafeInteger(r.value_p75) || r.value_p75 <= 0) return `${r.slug} has P75 ${r.value_p75}`;
    if (r.value_p25 > r.implied_value_usd || r.implied_value_usd > r.value_p75) return `${r.slug} breaks P25 <= P50 <= P75`;
    if (r.peer_comps.length !== 3) return `${r.slug} has ${r.peer_comps.length} peer comps`;
  }
  return null;
}

/** Build the ranked board and every validation figure the dashboard states. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const asOf = snapshot.as_of;
  const all = snapshot.protocols.map((p) => featureOf(p, asOf));
  const bySlug = new Map(all.map((f) => [f.p.slug, f]));

  const listedRecords = snapshot.protocols.filter((p) => p.mcap_usd !== null);
  const nonpositive = listedRecords.filter((p) => (p.mcap_usd as number) <= 0);
  const allPositive: CalibrationRow[] = all
    .filter((f) => f.p.mcap_usd !== null && f.p.mcap_usd > 0)
    .map((f) => ({ ...f, y: LN(f.p.mcap_usd as number) }));
  const cleaning = cleanTraining(allPositive);
  const cleaned = cleaning.rows;

  // The four-arm strict-LOO ablation, scored on the same cleaned evaluation records.
  const runs = [1, 2, 3, 4].map((arm) => evaluateArm(arm, cleaned, cleaned, allPositive));
  let winner = runs[0]!;
  for (const run of runs) {
    if (run.median_ape_pct < winner.median_ape_pct || (run.median_ape_pct === winner.median_ape_pct && run.spearman > winner.spearman)) winner = run;
  }

  // Refit the winning arm once on the whole cleaned set, then score the board from it.
  const winningDesign = (f: Feature): number[] => designFor(winner.id, f);
  const finalCoef = winner.id === 1 ? [0] : winner.id === 4 ? fitWeighted(cleaned, winningDesign, null) : fitHuber(cleaned, winningDesign);
  const finalPeers = winner.id === 1 ? familyPeers(cleaned, [0], () => [0]) : familyPeers(cleaned, finalCoef, winningDesign);
  const finalLimits = limitsOf(finalPeers);
  const q25 = quantile(winner.residuals, 25);
  const q75 = quantile(winner.residuals, 75);

  const scoreFinal = (f: Feature): { log_pred: number; multiple: number; p50: number; p25: number; p75: number; adjustment: Adjustment } => {
    const tvl = Math.max(f.p.tvl_usd, 1);
    if (winner.id === 1) {
      const { multiple, n } = categoryMedian(f, finalPeers);
      const logPred = LN(Math.max(1, tvl * multiple));
      const factor = Math.sqrt(1 + 4 / (n + 4));
      const p50 = EXP(logPred);
      return {
        log_pred: logPred,
        multiple,
        p50,
        p25: EXP(logPred + q25 * factor),
        p75: EXP(logPred + q75 * factor),
        adjustment: { adjustment: 0, n, basis: 'category', category_mean: 0, category_n: n, sector_mean: 0, sector_n: n },
      };
    }
    const base = predictLog(finalCoef, winningDesign, f);
    const adjustment = adjustmentFor(f, finalPeers, finalLimits);
    const multiple = clamp(EXP(base + adjustment.adjustment) / tvl, finalLimits.mult_low, finalLimits.mult_high);
    const logPred = LN(Math.max(1, tvl * multiple));
    const factor = Math.sqrt(1 + 4 / (adjustment.n + 4));
    return {
      log_pred: logPred,
      multiple,
      p50: EXP(logPred),
      p25: EXP(logPred + q25 * factor),
      p75: EXP(logPred + q75 * factor),
      adjustment,
    };
  };

  const { candidates, audit } = classifyExclusions(snapshot);
  const watchlist = new Set(snapshot.watchlist);

  // Version-family membership over every protocol, for the detail view's note.
  const families = new Map<string, SnapshotProtocol[]>();
  for (const p of snapshot.protocols) {
    const key = familyKey(p.slug);
    const list = families.get(key);
    if (list === undefined) families.set(key, [p]);
    else list.push(p);
  }

  const scoredRows = candidates.map((p) => {
    const f = bySlug.get(p.slug)!;
    const scored = scoreFinal(f);
    const implied = Math.max(1, Math.round(scored.p50));
    const p25 = Math.max(1, Math.min(implied, Math.round(scored.p25)));
    const p75 = Math.max(implied, Math.round(scored.p75));
    const route = recommendedChainFor(p.chains);
    const firstChain = p.chains[0] ?? route.chain;
    const firstTier = gasTierFor(firstChain);
    const plan = planFor(p.name, route.chain, p.chains, f.sector);
    const routeSavings = Math.round(plan.action_count * (firstTier.gas_usd - plan.gas_tier.gas_usd) * 100) / 100;
    const ev = evMatrix(plan, p.tvl_usd, implied);
    const siblings = (families.get(f.family) ?? []).filter((s) => s.slug !== p.slug).map((s) => s.name);
    const flags: string[] = [];
    if (f.micro) flags.push('micro_tvl');
    if (siblings.length > 0) flags.push('family_member');
    if (f.age === null) flags.push('missing_age');
    if (p.change_7d === null) flags.push('null_momentum');
    const minutes = plan.steps.reduce((n, step) => n + step.minutes, 0);
    return {
      p,
      f,
      scored,
      implied,
      p25,
      p75,
      plan,
      route,
      firstChain,
      routeSavings,
      ev,
      siblings,
      flags,
      minutes,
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
    momentum_tag: s.f.momentum,
    mcap_usd: null,
    listed_at: s.p.listed_at,
    age_days: s.f.age,
    token_status: 'pre-token',
    watchlist: watchlist.has(s.p.slug),
    implied_value_usd: s.implied,
    value_p25: s.p25,
    value_p75: s.p75,
    n_peers: s.scored.adjustment.n,
    peer_comps: peerComps(s.f, cleaned),
    farm_steps: s.plan.steps.map((step) => step.text),
    farm_cost_usd: s.plan.action_count * s.plan.gas_tier.gas_usd,
    farm_minutes: s.minutes,
    ev: s.ev,
    farm_efficiency: s.efficiency,
    hygiene_flags: s.flags,
    family: s.f.family,
    family_note: s.siblings.length > 0 ? `Version family ${s.f.family}: ${s.siblings.length} other record${s.siblings.length === 1 ? '' : 's'} share this family key and are consolidated for peer stats. Siblings: ${s.siblings.slice(0, 6).join(', ')}${s.siblings.length > 6 ? ', …' : ''}.` : null,
    primary_chain: s.plan.primary_chain,
    recommended_chain: s.route.chain,
    first_chain: s.firstChain,
    route_chain_count: Math.max(1, s.p.chains.length),
    route_savings_usd: s.routeSavings,
    gas_tier: s.plan.gas_tier.label,
    gas_per_action: s.plan.gas_tier.gas_usd,
    onchain_actions: s.plan.action_count,
    model: {
      log_tvl: Math.round(s.f.log_tvl * 1e6) / 1e6,
      log_age: Math.round(s.f.log_age * 1e6) / 1e6,
      log_chains: Math.round(s.f.log_chains * 1e6) / 1e6,
      category_adjustment: Math.round(s.scored.adjustment.category_mean * 1e6) / 1e6,
      sector_adjustment: Math.round(s.scored.adjustment.sector_mean * 1e6) / 1e6,
      adjustment_basis: s.scored.adjustment.basis,
      predicted_log_multiple: Math.round(LN(Math.max(s.scored.multiple, 1e-9)) * 1e6) / 1e6,
      implied_multiple: Math.round(s.scored.multiple * 1e4) / 1e4,
    },
  }));

  const live: LiveRow[] = allPositive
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

  const categoryCounts: Record<string, number> = {};
  for (const r of cleaned) {
    const key = r.p.category ?? '';
    categoryCounts[key] = (categoryCounts[key] ?? 0) + 1;
  }

  const hygiene: HygieneCounts = {
    nonpositive_mcap: nonpositive.length,
    cex_removed_training: cleaning.cex_removed,
    tiny_tvl_removed_training: cleaning.tiny_tvl_removed,
    outliers_removed_training: cleaning.outliers_removed,
    training_records: cleaned.length,
    micro_tvl: board.filter((r) => r.hygiene_flags.includes('micro_tvl')).length,
    family_members: board.filter((r) => r.hygiene_flags.includes('family_member')).length,
    missing_age: board.filter((r) => r.hygiene_flags.includes('missing_age')).length,
    null_momentum: board.filter((r) => r.hygiene_flags.includes('null_momentum')).length,
  };

  const coefficients = winner.id === 1
    ? { intercept: 0, log_tvl: 0, log_age: 0, log_chains: 0 }
    : {
        intercept: Math.round(finalCoef[0]! * 1e4) / 1e4,
        log_tvl: Math.round(finalCoef[1]! * 1e4) / 1e4,
        log_age: Math.round((finalCoef[2] ?? 0) * 1e4) / 1e4,
        log_chains: Math.round((finalCoef[3] ?? 0) * 1e4) / 1e4,
      };

  const metrics: ModelMetrics = {
    n_listed_records: listedRecords.length,
    n_calibration: allPositive.length,
    n_nonpositive_mcap: nonpositive.length,
    n_training: cleaned.length,
    n_eval: cleaned.length,
    n_cex_removed: cleaning.cex_removed,
    n_tiny_tvl_removed: cleaning.tiny_tvl_removed,
    n_outliers_removed: cleaning.outliers_removed,
    train_tvl_floor: MODEL_CONSTANTS.train_tvl_floor,
    outlier_band_low: Math.round(cleaning.band_low * 1e4) / 1e4,
    outlier_band_high: Math.round(cleaning.band_high * 1e4) / 1e4,
    n_board: board.length,
    n_watchlist: snapshot.watchlist.length,
    n_watchlist_covered: audit.watchlist_covered,
    winning_arm: winner.id,
    model_kind: winner.id === 1 ? 'category_median' : 'robust_loglinear',
    loo_spearman: Math.round(winner.spearman * 1e4) / 1e4,
    median_ape_pct: Math.round(winner.median_ape_pct * 100) / 100,
    loo_residual_q25: Math.round(q25 * 1e4) / 1e4,
    loo_residual_q75: Math.round(q75 * 1e4) / 1e4,
    mult_band_low: Math.round(finalLimits.mult_low * 1e4) / 1e4,
    mult_band_high: Math.round(finalLimits.mult_high * 1e4) / 1e4,
    coefficients,
    sector_counts: sectorCounts,
  };

  const ablation: AblationArm[] = runs.map((run) => {
    const meta = ARM_META.find((m) => m.id === run.id)!;
    return {
      id: run.id,
      name: meta.name,
      features: meta.features,
      fit: meta.fit,
      cleaning: meta.cleaning,
      n_eval: cleaned.length,
      spearman: Math.round(run.spearman * 1e4) / 1e4,
      median_ape_pct: Math.round(run.median_ape_pct * 100) / 100,
    };
  });

  // The calibration scatter: a strict-LOO prediction for all 128 positive-mcap records, with the 13
  // records the cleaning removed shown apart from the 115 training records.
  const trainingSlugs = new Set(cleaned.map((r) => r.p.slug));
  const calibrationPool = winner.id === 4 ? allPositive : cleaned;
  const calibration: CalibrationPoint[] = allPositive.map((holdout) => {
    const train = calibrationPool.filter((r) => r.p.slug !== holdout.p.slug);
    const { p50 } = predictWith(winner.id, holdout, train);
    return {
      slug: holdout.p.slug,
      actual: holdout.p.mcap_usd as number,
      predicted: Math.max(1, p50),
      in_training: trainingSlugs.has(holdout.p.slug),
    };
  });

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
      audit,
      ablation,
      calibration,
      category_counts: categoryCounts,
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
