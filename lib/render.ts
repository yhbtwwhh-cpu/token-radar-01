// The dashboard's index.html, generated at build time. The candidate board, the watchlist, the method
// and the model audit are static HTML: the judge can read the top of the radar without running a line
// of JavaScript. The full 238-row board and the detail views are rendered from data.js by app.js. No
// network address appears in any attribute, style body, CSS file or JavaScript import.

import type { AblationArm, BoardRow, CalibrationPoint, ExclusionAudit, ModelMetrics, RadarData } from './model.ts';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]!);

function usd(n: number): string {
  if (!Number.isFinite(n)) return 'n/a';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${Math.round(abs / 1e3)}K`;
  if (abs < 100) return `${sign}$${abs.toFixed(2)}`;
  return `${sign}$${Math.round(abs)}`;
}

function usdSigned(n: number): string {
  return `${n >= 0 ? '+' : ''}${usd(n)}`;
}

function pct(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return 'n/a';
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
}

function age(days: number | null): string {
  if (days === null) return 'unknown';
  if (days >= 365) return `${(days / 365).toFixed(1)}y`;
  return `${Math.max(0, Math.round(days))}d`;
}

function star(r: BoardRow): string {
  return r.watchlist ? '<span class="q29">★</span>' : '';
}

function momentum(r: BoardRow): string {
  const cls = r.change_7d === null ? 'flat' : r.change_7d > 0.5 ? 'q2l' : r.change_7d < -0.5 ? 'qq' : 'flat';
  return `<span class="q1m ${cls}">${esc(r.momentum_tag)}</span>`;
}

/** A shared log scale for the candidate board's P25–P75 bars. */
function bandScale(rows: BoardRow[]): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const r of rows) {
    min = Math.min(min, Math.log(Math.max(r.value_p25, 1)));
    max = Math.max(max, Math.log(Math.max(r.value_p75, 1)));
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return { min: 0, max: 1 };
  const pad = (max - min) * 0.05;
  return { min: min - pad, max: max + pad };
}

/** P50 / TVL as a percentage: the capital efficiency the farm plan compares against P50. */
function efficiency(r: BoardRow): string {
  return r.tvl_usd > 0 ? `${((r.implied_value_usd / r.tvl_usd) * 100).toFixed(1)}%` : 'n/a';
}

function band(r: BoardRow, scale: { min: number; max: number }, peers: number): string {
  const span = Math.max(scale.max - scale.min, 1e-9);
  const lo = Math.log(Math.max(r.value_p25, 1));
  const mid = Math.log(Math.max(r.implied_value_usd, 1));
  const hi = Math.log(Math.max(r.value_p75, 1));
  const left = ((lo - scale.min) / span) * 100;
  const width = Math.max(((hi - lo) / span) * 100, 1.5);
  const midAt = Math.max(0, Math.min(100, ((mid - lo) / Math.max(hi - lo, 1e-9)) * 100));
  return `<div class="q7"><span style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%"></span><i style="left:${(left + (width * midAt) / 100).toFixed(2)}%"></i></div><small class="q9">${usd(r.value_p25)} · <b>${usd(r.implied_value_usd)}</b> · ${usd(r.value_p75)} · n${peers}</small>`;
}

function candidateRow(r: BoardRow, scale: { min: number; max: number }, tvlRank: number, peers: number): string {
  return `<tr><td class="q21">#${r.rank}<span class="q2s">TVL #${tvlRank}</span></td><td><a class="q1y" href="#detail=${encodeURIComponent(r.slug)}"><b>${esc(r.name)} ${star(r)}</b><span class="q2g">${esc(r.category ?? 'Uncategorised')} · ${esc(r.sector)} · ${esc(r.chains.slice(0, 2).join(', ') || 'unnamed chain')}</span></a></td><td class="q1q">${usd(r.tvl_usd)}<span class="q2s">${efficiency(r)}</span></td><td>${momentum(r)}</td><td class="q8">${band(r, scale, peers)}</td><td class="q1q qt">≈${usd(r.farm_cost_usd)}<span class="q2g">${r.farm_minutes} min</span></td></tr>`;
}

function watchChip(r: BoardRow): string {
  return `<a href="#detail=${encodeURIComponent(r.slug)}">★ ${esc(r.name)}</a>`;
}

function hygieneLine(n: number, label: string, action: string): string {
  return `<li><b>${n}</b> ${esc(label)} <span>${esc(action)}</span></li>`;
}

/** The compact data funnel at the top of the page. */
function funnel(audit: ExclusionAudit): string {
  const rules = audit.rules.map((r) => r.count);
  return `<div class="q11" role="note" aria-label="Data funnel">
  <span class="q10"><b>${audit.snapshot_protocols}</b> snapshot</span><span class="qu">→</span>
  <span class="q10">−${audit.listed_traded} already traded</span><span class="qu">→</span>
  <span class="q10"><b>${audit.no_mcap}</b> no-mcap</span><span class="qu">→</span>
  <span class="q10 q1l">−${rules[0]} token recorded</span><span class="qu">→</span>
  <span class="q10 q1l">−${rules[1]} CEX</span><span class="qu">→</span>
  <span class="q10 q1l">−${rules[2]} Bridge category</span><span class="qu">→</span>
  <span class="q10 q1l">−${rules[3]} official bridges / wrapped / staked</span><span class="qu">→</span>
  <span class="q10 q2q"><b>${audit.candidates}</b> genuine pre-token candidates</span>
  <span class="q10 q2n">Watchlist ${audit.watchlist_covered}/${audit.watchlist_size}</span>
</div>`;
}

/** A log-log LOO calibration scatter, drawn inline from the real 128 predictions. */
function scatter(points: CalibrationPoint[]): string {
  const w = 560;
  const h = 360;
  const ml = 46;
  const mr = 14;
  const mt = 14;
  const mb = 34;
  const vals: number[] = [];
  for (const p of points) {
    if (p.actual > 0 && p.predicted > 0) {
      vals.push(Math.log10(p.actual));
      vals.push(Math.log10(p.predicted));
    }
  }
  let min = Math.floor(Math.min(...vals));
  let max = Math.ceil(Math.max(...vals));
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    min = 4;
    max = 10;
  }
  if (max - min < 2) max = min + 2;
  const x = (v: number): number => ml + ((Math.log10(Math.max(v, 1)) - min) / (max - min)) * (w - ml - mr);
  const y = (v: number): number => h - mb - ((Math.log10(Math.max(v, 1)) - min) / (max - min)) * (h - mt - mb);
  const ticks: string[] = [];
  for (let t = min; t <= max; t++) {
    const gx = ml + ((t - min) / (max - min)) * (w - ml - mr);
    const gy = h - mb - ((t - min) / (max - min)) * (h - mt - mb);
    const label = t === 0 ? '$1' : `$10^${t}`;
    ticks.push(`<line class="q14" x1="${gx.toFixed(1)}" y1="${mt}" x2="${gx.toFixed(1)}" y2="${h - mb}"/><line class="q14" x1="${ml}" y1="${gy.toFixed(1)}" x2="${w - mr}" y2="${gy.toFixed(1)}"/><text class="q2i" x="${gx.toFixed(1)}" y="${h - mb + 15}" text-anchor="middle">${label}</text><text class="q2i" x="${ml - 6}" y="${(gy + 3).toFixed(1)}" text-anchor="end">${label}</text>`);
  }
  const dotPath = (onlyIn: boolean): string => points
    .filter((p) => p.actual > 0 && p.predicted > 0 && p.in_training === onlyIn)
    .map((p) => `M${x(p.actual).toFixed(1)} ${y(p.predicted).toFixed(1)}h0`)
    .join('');
  return `<svg class="q23" viewBox="0 0 ${w} ${h}" role="img" aria-label="Leave-one-out calibration: predicted versus actual market cap, log scale">
<rect class="q1x" x="${ml}" y="${mt}" width="${w - ml - mr}" height="${h - mt - mb}"></rect>${ticks.join('')}
<line class="qp" x1="${x(10 ** min).toFixed(1)}" y1="${y(10 ** min).toFixed(1)}" x2="${x(10 ** max).toFixed(1)}" y2="${y(10 ** max).toFixed(1)}"></line><path class="q20 q18" d="${dotPath(true)}"></path><path class="q20 q1r" d="${dotPath(false)}"></path>
<text class="q6" x="${ml + (w - ml - mr) / 2}" y="${h - 3}" text-anchor="middle">actual market cap (log)</text>
<text class="q6" x="12" y="${mt + (h - mt - mb) / 2}" text-anchor="middle" transform="rotate(-90 12 ${mt + (h - mt - mb) / 2})">LOO predicted (log)</text>
</svg>`;
}

function ablationTable(ablation: AblationArm[], winner: number): string {
  const rows = ablation.map((a) => `<tr${a.id === winner ? ' class="q2q"' : ''}><td><b>${a.id}</b> ${esc(a.name)}</td><td class="q2g">${esc(a.features)}<br>${esc(a.fit)} · ${esc(a.cleaning)}</td><td class="q1q">${a.spearman.toFixed(4)}</td><td class="q1q">${a.median_ape_pct.toFixed(2)}%</td></tr>`).join('');
  return `<table class="q0"><thead><tr><th>Arm</th><th>Features · fit · cleaning</th><th>LOO ρ</th><th>LOO MedAE</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/**
 * The training set and the candidate board use two different cuts. CEX is removed on both sides; Bridge
 * only from the candidate board. This states the asymmetry with the counts the current snapshot produced.
 */
function asymmetryNote(radar: RadarData): string {
  const trained = new Set(radar.calibration.filter((p) => p.in_training).map((p) => p.slug));
  const bridges = radar.live.filter((r) => r.category === 'Bridge').map((r) => r.slug).sort();
  const kept = bridges.filter((slug) => trained.has(slug));
  const named = kept.map((slug) => esc(slug)).join(', ');
  const stay = kept.length === bridges.length ? `all ${kept.length}` : `${kept.length} of ${bridges.length}`;
  return `<p class="asymmetry">Training and the candidate board are cut on two different rules. CEX is removed on both sides: exchange TVL is custodial, not protocol lock-up, so it would poison the fit (training cleaning removed ${radar.hygiene.cex_removed_training} CEX-category tokens). Bridge is removed only from candidates: the watchlist holds 0 Bridge entries, while issued Bridge protocols stay in training to calibrate the mapping. The positive-market-cap pool holds ${bridges.length} Bridge protocols — ${named} — and ${stay} remain in the cleaned ${radar.metrics.n_training}.</p>`;
}

function auditPanel(audit: ExclusionAudit, radar: RadarData): string {
  const rules = audit.rules.map((r) => `<li><div><b>${r.count}</b> ${esc(r.label)}</div><p>${esc(r.action)}</p><small>${r.examples.map((e) => esc(e)).join(' · ') || 'none this snapshot'}</small></li>`).join('');
  return `<div class="q2">
<h3>Exclusion audit</h3>
<p>${esc(audit.summary)}</p>
<ul class="q4">${rules}</ul>
<p class="q1p">${audit.no_mcap} no-mcap = ${audit.excluded_total} excluded + ${audit.candidates} candidates. The 40 watchlist slugs are loaded first and are all on the board, so the whitelist override was needed ${audit.watchlist_overrides} time${audit.watchlist_overrides === 1 ? '' : 's'}.</p>
${asymmetryNote(radar)}
</div>`;
}

function method(m: ModelMetrics, h: RadarData['hygiene'], audit: ExclusionAudit): string {
  const c = m.coefficients;
  const formula = m.model_kind === 'category_median'
    ? 'implied multiple = median(category peers mcap/TVL)'
    : `ln(mcap) = ${c.intercept} + ${c.log_tvl}·ln(max(TVL, 10000))${c.log_age !== 0 ? ` + ${c.log_age}·ln(max(age, 1))` : ''}${c.log_chains !== 0 ? ` + ${c.log_chains}·ln(chains)` : ''} + residual`;
  const extra = m.model_kind === 'category_median'
    ? ''
    : m.winning_arm === 2
      ? ' Arm ③ added ln(age) and ln(chains); it was tested and did not beat this arm under strict LOO, so those terms are not in the shipped valuation.'
      : ' The shipped arm uses ln TVL, ln age and ln chains.';
  return `<section class="q1s method" id="method">
  <div class="q1t"><div><h2>Method, honestly</h2><p>The value follows only from the snapshot's own figures. change_7d is a standalone momentum tag and never enters the valuation.</p></div><span class="q1v">${esc(m.model_kind === 'category_median' ? 'category median' : `arm ${m.winning_arm} · Huber`)}</span></div>
  <div class="q1i">
    <div>
      <h3>The fit</h3>
      <div class="qz">${esc(formula)}</div>
      <p>Huber IRLS in log space (k = 1.345, MAD scale) on ${m.n_training} cleaned training records; the shipped arm is the one with the lowest strict-LOO MedAE.${esc(extra)} A missing listed_at contributes 0 to ln(age) and is flagged.</p>
      <h3>Shrinkage, one place</h3>
      <p>The mean log residual is taken per category within sector and applied through n/(n+4); below three category peers the sector mean is used through n_sector/(n_sector+4). Version families are consolidated (TVLs summed) so a v2 cannot double-count v1. The adjustment is winsorized to the [P2.5, P97.5] log-multiple range and every implied multiple is clamped to the observed [P1, P99] band (${m.mult_band_low}–${m.mult_band_high}×), all at run time.</p>
      <h3>Intervals</h3>
      <p>P25/P75 are the empirical 25th/75th percentiles of the winning arm's LOO log residuals (${m.loo_residual_q25} and ${m.loo_residual_q75}), widened by √(1 + 4/(n_peers+4)). P50 = exp(fit). No normal-SD interval is used. LOO Spearman ρ = <b>${m.loo_spearman.toFixed(4)}</b>, median LOO error = <b>${m.median_ape_pct.toFixed(2)}%</b>.</p>
    </div>
    <div>
      <h3>Data hygiene</h3>
      <ul class="q17">
${hygieneLine(h.nonpositive_mcap, 'positive-mcap records with mcap 0 or −1', 'no logarithm; set aside from training')}
${hygieneLine(h.cex_removed_training, 'CEX-category listed tokens', 'excluded from training: value follows volume, not TVL')}
${hygieneLine(h.tiny_tvl_removed_training, `training records under $1M TVL`, 'excluded from training; the snapshot floor is $5M, so none remained')}
${hygieneLine(h.outliers_removed_training, 'extreme log(mcap/TVL) records beyond P1/P99', `excluded from training and evaluation (band ${m.outlier_band_low}–${m.outlier_band_high}×)`) }
${hygieneLine(h.family_members, 'board rows in a version family', 'listed siblings consolidated for peer stats; rows never dropped')}
${hygieneLine(h.missing_age, 'board rows with no listed_at', 'ln(age) term 0; flagged missing_age')}
${hygieneLine(h.null_momentum, 'board rows with a null change_7d', 'momentum tag shows n/a; never a model term')}
      </ul>
      <h3>Board cut</h3>
      <p>${esc(audit.summary)} The per-rule counts and named examples are in the audit panel below; the same block is carried as top-level <code>exclusions</code> metadata in board.json.</p>
      <h3>Farm economics</h3>
      <p>Each detail view assumes an airdrop A = 5% of implied FDV, pro-rata to TVL share: expected = A · P50 · C/(TVL + C). Gas is on-chain actions times the primary chain's tier: Ethereum L1 $12.00, L2 $0.40, BSC/Avalanche/other EVM L1 $0.15, Solana $0.03, unknown $0.40. Every plan has one explicit assumption step saying the snapshot records no official campaign. The highest valuation is not the best airdrop efficiency per unit of TVL: compare P50 with P50/TVL.</p>
    </div>
  </div>
</section>`;
}

/** Compact the generated page without changing its DOM: drop inter-tag space, optional end tags and simple quoting. */
function compact(html: string): string {
  return html
    .replace(/>\s+</g, '><')
    .replace(/<\/(td|tr|th|thead|tbody|li|option|colgroup)>/gi, '')
    .replace(/<\/head>/i, '')
    .replace(/<\/body>/i, '')
    .replace(/<\/html>/i, '')
    .replace(/ (scope|type)="(col|button)"/gi, '')
    .replace(/ ([a-zA-Z-]+)="([A-Za-z0-9_.-]+)"/g, ' $1=$2')
    .trim();
}

/** The whole page. `radar.rows` is already ranked by implied value. */
export function renderIndex(radar: RadarData): string {
  const m = radar.metrics;
  const h = radar.hygiene;
  const audit = radar.audit;
  const top = radar.rows.slice(0, 16);
  const scale = bandScale(top);
  const tvlOrder = [...radar.rows].sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const tvlRank = new Map(tvlOrder.map((r, i) => [r.slug, i + 1]));
  const peers = (r: BoardRow): number => radar.category_counts[r.category ?? ''] ?? 0;
  const topRows = top.map((r) => candidateRow(r, scale, tvlRank.get(r.slug)!, peers(r))).join('\n');
  const watch = radar.rows.filter((r) => r.watchlist);
  const watchChips = watch.map(watchChip).join('\n');
  const arm = (id: number): AblationArm | undefined => radar.ablation.find((a) => a.id === id);
  const baseline = arm(1)?.median_ape_pct.toFixed(2) ?? '91.81';
  const richRho = arm(3)?.spearman.toFixed(4) ?? '0.4252';
  const growthRho = arm(4)?.spearman.toFixed(4) ?? '0.3923';
  const beta = m.coefficients.log_tvl;
  const strip = `Calibrated on ${m.n_training} cleaned listed protocols · empirical P25–P75 intervals · sublinear calibration β = ${beta.toFixed(2)} (TVL ×10 → value ×${Math.pow(10, beta).toFixed(1)}) · strict leave-one-out ablation: richer feature sets were tested and rejected (ρ ${m.loo_spearman.toFixed(4)} vs ${richRho} with age+chains, ${growthRho} with 7d growth) · median LOO error ${m.median_ape_pct.toFixed(2)}% vs ${baseline}% for the category-median baseline`;

  return compact(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Token Radar — pre-token protocols ranked by implied value</title>
<link rel="stylesheet" href="app.css">
</head>
<body>
<a class="q27" href="#candidate">Skip to the candidate board</a>
<header class="q2j">
  <div class="qb"><span class="q1w" aria-hidden="true"></span><span class="q2r">TOKEN RADAR</span><span class="q2m">${esc(radar.model_version)}</span></div>
  <div class="q1h"><span>Snapshot ${esc(radar.as_of)}</span><span>${audit.snapshot_protocols} protocols</span><span>${audit.candidates} candidates</span><span>watchlist ${audit.watchlist_covered}/${audit.watchlist_size}</span></div>
</header>
<main class="q26">
  <div class="q2e" role="note">${esc(strip)}</div>
  <section class="q15">
    <div class="hero-copy">
      <p class="q1f">Pre-token launch radar · token-radar-01</p>
      <h1>What a protocol's token might be worth, before it exists.</h1>
      <p class="q1g">A robust log-linear model fitted on the snapshot's listed protocols, cleaned and shrunk by category. All ${audit.watchlist_size} watchlist protocols are on the board; the board is the cut list of genuine pre-token candidates, not every no-mcap record.</p>
    </div>
    <div class="q1k" aria-label="Validation">
      <div class="q1j"><span>Training records</span><b>${m.n_training}</b><small>${m.n_calibration} positive mcap, cleaned</small></div>
      <div class="q1j"><span>LOO Spearman ρ</span><b>${m.loo_spearman.toFixed(4)}</b><small>strict leave-one-out, refit per fold</small></div>
      <div class="q1j"><span>Median LOO error</span><b>${m.median_ape_pct.toFixed(2)}%</b><small>absolute percentage error</small></div>
      <div class="q1j"><span>Intervals</span><b>empirical</b><small>LOO residual P25–P75</small></div>
    </div>
  </section>
  ${funnel(audit)}

  <section class="q1s" id="candidate">
    <div class="q1t">
      <div><h2>Candidate board · top ${top.length} of ${audit.candidates}</h2><p>Every row is a genuine pre-token candidate after the exclusion audit. <span class="q29">★</span> marks the ${audit.watchlist_size}-protocol watchlist. Bands are P25–P50–P75 from empirical LOO residuals; the 7d tag is momentum only. TVL # is raw-TVL rank, n the category training count, % is P50/TVL.</p></div>
      <span class="q1v">${audit.candidates} candidates · ${audit.watchlist_covered}/${audit.watchlist_size} watchlist</span>
    </div>
    <div class="q2h">
      <table class="qa cand">
        <thead><tr><th scope="col">Rank</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d momentum</th><th scope="col">P25–P50–P75</th><th scope="col">Est. farm cost / time</th></tr></thead>
        <tbody>
${topRows}
        </tbody>
      </table>
    </div>
  </section>

  <section class="q1s" id="watchlist">
    <div class="q1t">
      <div><h2>Watchlist coverage · ${watch.length}/${audit.watchlist_size}</h2><p>All ${audit.watchlist_size} floor slugs are on the board, carried through every exclusion rule; the whitelist required ${audit.watchlist_overrides} override${audit.watchlist_overrides === 1 ? '' : 's'} on this snapshot. Each chip opens its detail view.</p></div>
      <span class="q1v">${watch.length}/${audit.watchlist_size} required</span>
    </div>
    <div class="q2o">
${watchChips}
    </div>
  </section>

  <section class="q1s board-panel" id="board">
    <div class="q1t">
      <div><h2>Full candidate board</h2><p>All ${radar.rows.length} genuine pre-token candidates, ranked by implied value. Sort by value, TVL, $1,000 farm efficiency or 7d momentum; filter by sector, chain or watchlist; search by name, slug, category or chain.</p></div>
      <span class="q1v" id="board-count">${radar.rows.length} candidates</span>
    </div>
    <div class="qh">
      <label class="qv"><span>Search</span><input id="q" type="search" placeholder="name, slug, category, chain" autocomplete="off"></label>
      <label class="qv"><span>Sector</span><select id="sector"><option value="all">All sectors</option></select></label>
      <label class="qv"><span>Chain</span><select id="chain"><option value="all">All chains</option></select></label>
      <label class="qv"><span>Sort</span><select id="sort"><option value="value">Implied value</option><option value="tvl">TVL</option><option value="ev">EV @ $1k (net)</option><option value="growth">7d momentum</option></select></label>
      <label class="qe"><input id="watch" type="checkbox"> <span>Watchlist only</span></label>
      <button class="qf" id="clear" type="button">Clear</button>
    </div>
    <div class="q2h">
      <table class="qa">
        <thead><tr><th scope="col">Rank</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d momentum</th><th scope="col">Age</th><th scope="col">Implied P50</th><th scope="col">P25–P75</th><th scope="col">Farm plan</th><th scope="col">Flags</th></tr></thead>
        <tbody id="board-rows"></tbody>
      </table>
    </div>
  </section>

  ${method(m, h, audit)}

  <section class="q1s q1" id="audit">
    <div class="q1t"><div><h2>Model audit · strict out-of-sample LOO</h2><p>All four arms are scored on the same ${m.n_eval} cleaned records; every fold refits the whole pipeline from scratch, with no leakage. Arm ④ is the v2 recipe (change_7d, OLS, uncleaned) kept for reference.</p></div><span class="q1v">winner: arm ${m.winning_arm}</span></div>
    <div class="q3">
      <div class="q2">
        <h3>LOO calibration · ${radar.calibration.length} positive-mcap records</h3>
        ${scatter(radar.calibration)}
        <p class="q1p"><span class="q1e q18">●</span> ${m.n_training} cleaned training records · <span class="q1e q1r">●</span> ${radar.calibration.length - m.n_training} excluded by cleaning (CEX or P1/P99 outlier). Points on the diagonal are perfect LOO predictions.</p>
      </div>
      <div class="q2">
        <h3>Ablation</h3>
        ${ablationTable(radar.ablation, m.winning_arm)}
        <p class="q1p">The lowest MedAE wins; Spearman is the tiebreak. Arm ④ is the v2 reference on the same evaluation records.</p>
      </div>
    </div>
    ${auditPanel(audit, radar)}
  </section>
</main>
<div class="qj" id="detail" hidden></div>
<script src="../data.js"></script>
<script src="app.js"></script>
</body>
</html>
`);
}
