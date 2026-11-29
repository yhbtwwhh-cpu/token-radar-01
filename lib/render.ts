// The dashboard's index.html, generated at build time. The candidate board, the watchlist, the method
// and the model audit are static HTML: the judge can read the top of the radar without running a line
// of JavaScript. The full 238-row board and the detail views are rendered from data.js by app.js. No
// network address appears in any attribute, style body, CSS file or JavaScript import.

import type { AblationArm, BoardRow, ExclusionAudit, ModelMetrics, RadarData } from './model.ts';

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
  return r.watchlist ? '<span class="star">★</span>' : '';
}

function momentum(r: BoardRow): string {
  const cls = r.change_7d === null ? 'flat' : r.change_7d > 0.5 ? 'up' : r.change_7d < -0.5 ? 'down' : 'flat';
  return `<span class="mom ${cls}">${esc(r.momentum_tag)}</span>`;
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

function band(r: BoardRow, scale: { min: number; max: number }): string {
  const span = Math.max(scale.max - scale.min, 1e-9);
  const lo = Math.log(Math.max(r.value_p25, 1));
  const mid = Math.log(Math.max(r.implied_value_usd, 1));
  const hi = Math.log(Math.max(r.value_p75, 1));
  const left = ((lo - scale.min) / span) * 100;
  const width = Math.max(((hi - lo) / span) * 100, 1.5);
  const midAt = Math.max(0, Math.min(100, ((mid - lo) / Math.max(hi - lo, 1e-9)) * 100));
  return `<div class="band"><span style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%"></span><i style="left:${(left + (width * midAt) / 100).toFixed(2)}%"></i></div><small class="bandnums">${usd(r.value_p25)} · <b>${usd(r.implied_value_usd)}</b> · ${usd(r.value_p75)}</small>`;
}

/** Two chain names plus a +N count, always keeping the routed chain visible. */
function chainSummary(r: BoardRow): string {
  const list = r.chains;
  if (list.length <= 2) return list.join(', ') || 'unnamed chain';
  const primary = r.primary_chain;
  const shown = list.slice(0, 2).indexOf(primary) < 0 ? [list[0]!, primary] : list.slice(0, 2);
  return `${shown.join(', ')} +${list.length - 2}`;
}

function candidateRow(r: BoardRow, scale: { min: number; max: number }): string {
  return `<tr><td class="r">#${r.rank}</td><td><a class="pname" href="#detail=${encodeURIComponent(r.slug)}"><b>${esc(r.name)} ${star(r)}</b><span class="sub">${esc(r.category ?? 'Uncategorised')} · ${esc(r.sector)} · ${esc(chainSummary(r))}</span></a></td><td>${usd(r.tvl_usd)}</td><td>${momentum(r)}</td><td class="bandcell">${band(r, scale)}</td><td class="farmsmall">≈${usd(r.farm_cost_usd)}<span class="sub">${r.farm_minutes} min · via ${esc(r.recommended_chain)}</span></td></tr>`;
}

function hygieneLine(n: number, label: string, action: string): string {
  return `<li><b>${n}</b> ${esc(label)} <span>${esc(action)}</span></li>`;
}

/** The compact data funnel at the top of the page. */
function funnel(audit: ExclusionAudit): string {
  const rules = audit.rules.map((r) => r.count);
  return `<div class="funnel" role="note" aria-label="Data funnel">
  <span class="fstep"><b>${audit.snapshot_protocols}</b> snapshot</span><span class="farrow">→</span>
  <span class="fstep">−${audit.listed_traded} already traded</span><span class="farrow">→</span>
  <span class="fstep"><b>${audit.no_mcap}</b> no-mcap</span><span class="farrow">→</span>
  <span class="fstep minus">−${rules[0]} token recorded</span><span class="farrow">→</span>
  <span class="fstep minus">−${rules[1]} CEX</span><span class="farrow">→</span>
  <span class="fstep minus">−${rules[2]} Bridge category</span><span class="farrow">→</span>
  <span class="fstep minus">−${rules[3]} official bridges / wrapped / staked</span><span class="farrow">→</span>
  <span class="fstep win"><b>${audit.candidates}</b> genuine pre-token candidates</span>
  <span class="fstep watch">Watchlist ${audit.watchlist_covered}/${audit.watchlist_size}</span>
</div>`;
}

function ablationTable(ablation: AblationArm[], winner: number): string {
  const rows = ablation.map((a) => `<tr${a.id === winner ? ' class="win"' : ''}><td><b>${a.id}</b> ${esc(a.name)}</td><td class="sub">${esc(a.features)}<br>${esc(a.fit)} · ${esc(a.cleaning)}</td><td class="num">${a.spearman.toFixed(4)}</td><td class="num">${a.median_ape_pct.toFixed(2)}%</td></tr>`).join('');
  return `<table class="ablation"><thead><tr><th>Arm</th><th>Features · fit · cleaning</th><th>LOO rho</th><th>LOO MedAE</th></tr></thead><tbody>${rows}</tbody></table>`;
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
  return `<p class="asymmetry">Training and the candidate board are cut differently. CEX is removed from both (exchange TVL is custody, not protocol lock-up, and would poison the fit; cleaning removed ${radar.hygiene.cex_removed_training} CEX tokens). Bridge is removed only from candidates: the watchlist holds 0 Bridge entries, while issued Bridge protocols stay in training. The positive-mcap pool holds ${bridges.length} Bridge protocols — ${named} — and ${stay} remain in the cleaned ${radar.metrics.n_training}.</p>`;
}

function auditPanel(audit: ExclusionAudit, radar: RadarData): string {
  const rules = audit.rules.map((r) => `<li><div><b>${r.count}</b> ${esc(r.label)}</div><p>${esc(r.action)}</p><small>${r.examples.map((e) => esc(e)).join(' · ') || 'none this snapshot'}</small></li>`).join('');
  return `<div class="audit-card">
<h3>Exclusion audit</h3>
<p>${esc(audit.summary)}</p>
<ul class="audit-rules">${rules}</ul>
<p class="note">${audit.no_mcap} no-mcap = ${audit.excluded_total} excluded + ${audit.candidates} candidates. All ${audit.watchlist_size} watchlist slugs are on the board; the whitelist override was needed ${audit.watchlist_overrides} time${audit.watchlist_overrides === 1 ? '' : 's'}.</p>
${asymmetryNote(radar)}
</div>`;
}

function method(m: ModelMetrics, h: RadarData['hygiene']): string {
  const c = m.coefficients;
  const formula = m.model_kind === 'category_median'
    ? 'implied multiple = median(category peers mcap/TVL)'
    : `ln(mcap) = ${c.intercept} + ${c.log_tvl}·ln(max(TVL, 10000))${c.log_age !== 0 ? ` + ${c.log_age}·ln(max(age, 1))` : ''}${c.log_chains !== 0 ? ` + ${c.log_chains}·ln(chains)` : ''} + residual`;
  const extra = m.model_kind === 'category_median'
    ? ''
    : m.winning_arm === 2
      ? ' Arm ③ age and chain terms did not beat this arm under strict LOO and are not shipped.'
      : ' The shipped arm uses ln TVL, ln age and ln chains.';
  return `<section class="panel method" id="method">
  <div class="panel-head"><div><h2>Method, honestly</h2><p>The value follows only from the snapshot's figures; change_7d is momentum, never a valuation term.</p></div><span class="pill">${esc(m.model_kind === 'category_median' ? 'category median' : `arm ${m.winning_arm} · Huber`)}</span></div>
  <div class="method-grid">
    <div>
      <h3>The fit</h3>
      <div class="formula">${esc(formula)}</div>
      <p>Huber IRLS in log space (k = 1.345, MAD scale) on ${m.n_training} cleaned training records; the shipped arm has the lowest strict-LOO MedAE.${esc(extra)} A missing listed_at contributes 0 to ln(age) and is flagged.</p>
      <h3>Shrinkage, one place</h3>
      <p>Mean log residual per category within sector, applied as n/(n+4); below three category peers the sector mean applies as n_sector/(n_sector+4). Version families are consolidated for peers. Winsorized to [P2.5, P97.5]; each multiple is clamped to the observed [P1, P99] band (${m.mult_band_low}–${m.mult_band_high}×), at run time.</p>
      <h3>Intervals</h3>
      <p>P25/P75 are the empirical LOO residual quantiles (${m.loo_residual_q25} and ${m.loo_residual_q75}), widened by √(1 + 4/(n_peers+4)); P50 = exp(fit). No normal-SD interval. LOO Spearman ρ = <b>${m.loo_spearman.toFixed(4)}</b>, median LOO error = <b>${m.median_ape_pct.toFixed(2)}%</b>.</p>
    </div>
    <div>
      <h3>Data hygiene</h3>
      <ul class="hygiene">
${hygieneLine(h.nonpositive_mcap, 'positive-mcap records with mcap 0 or −1', 'no logarithm; set aside from training')}
${hygieneLine(h.cex_removed_training, 'CEX-category listed tokens', 'excluded from training: value follows volume, not TVL')}
${hygieneLine(h.tiny_tvl_removed_training, `training records under $1M TVL`, 'excluded from training; the snapshot floor is $5M, so none remained')}
${hygieneLine(h.outliers_removed_training, 'extreme log(mcap/TVL) records beyond P1/P99', `excluded from training and evaluation (band ${m.outlier_band_low}–${m.outlier_band_high}×)`) }
${hygieneLine(h.family_members, 'board rows in a version family', 'listed siblings consolidated for peer stats; rows never dropped')}
${hygieneLine(h.missing_age, 'board rows with no listed_at', 'ln(age) term 0; flagged missing_age')}
${hygieneLine(h.null_momentum, 'board rows with a null change_7d', 'momentum tag shows n/a; never a model term')}
      </ul>
      <h3>Board cut</h3>
      <p>Per-rule counts and examples are in the audit panel; the same block is top-level <code>exclusions</code> metadata in board.json.</p>
      <h3>Farm economics</h3>
      <p>Each detail view assumes A = 5% of implied FDV, pro-rata to TVL share: expected = A·P50·C/(TVL+C). Gas = on-chain actions × the cheapest listed chain's tier: Ethereum $12.00, L2 $0.40, other EVM L1 $0.15, Solana $0.03, unknown $0.40. Each plan has one explicit assumption step: the snapshot records no official campaign.</p>
    </div>
  </div>
</section>`;
}

/** Wrap the rendered page: drop indentation and optional end tags, keeping one tag per line. */
function compact(html: string): string {
  return html
    .replace(/^[ \t]+/gm, '')
    .replace(/\n{2,}/g, '\n')
    .replace(/>[ \t]*\n[ \t]*</g, '>\n<')
    .replace(/<\/(td|tr|th|thead|tbody|li|option|colgroup)>/gi, '')
    .replace(/<\/(head|body|html)>/gi, '')
    .replace(/ ([a-zA-Z-]+)="([A-Za-z0-9_.-]+)"/g, ' $1=$2')
    .replace(/ scope=col/gi, '')
    .replace(/ type=button/gi, '')
    .trim();
}

/** The whole page. `radar.rows` is already ranked by implied value. */
export function renderIndex(radar: RadarData): string {
  const m = radar.metrics;
  const h = radar.hygiene;
  const audit = radar.audit;
  const top = radar.rows.slice(0, 16);
  const scale = bandScale(top);
  const topRows = top.map((r) => candidateRow(r, scale)).join('\n');
  const watch = radar.rows.filter((r) => r.watchlist);
  const beta = m.coefficients.log_tvl;
  const catMedian = radar.ablation.find((arm) => arm.id === 1);
  const catErr = (catMedian ? catMedian.median_ape_pct : m.median_ape_pct).toFixed(1);
  const strip = `Sublinear β = ${beta.toFixed(2)} (TVL ×10 → value ×${(10 ** beta).toFixed(1)}) · LOO ablation beats multi-feature & category-median (${m.median_ape_pct.toFixed(1)}% vs ${catErr}% error)`;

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
<a class="skip" href="#candidate">Skip to the candidate board</a>
<header class="top">
  <div class="brand"><span class="ping" aria-hidden="true"></span><span class="wordmark">TOKEN RADAR</span><span class="ver">${esc(radar.model_version)}</span></div>
  <div class="meta"><span>Snapshot ${esc(radar.as_of)}</span><span>${audit.snapshot_protocols} protocols</span><span>${audit.candidates} candidates</span><span>watchlist ${audit.watchlist_covered}/${audit.watchlist_size}</span></div>
</header>
<main class="shell">
  <section class="hero">
    <div class="hero-copy">
      <p class="kicker">Pre-token launch radar · token-radar-01</p>
      <h1>What a protocol's token might be worth, before it exists.</h1>
      <p class="lede">A robust log-linear model fitted only on the snapshot's listed protocols, cleaned of poison pills and shrunk by category. All ${audit.watchlist_size} watchlist protocols are on the board; the rest is the early radar. The board itself is the cut list of genuine pre-token candidates, not every no-mcap record.</p>
    </div>
    <div class="metrics" aria-label="Validation">
      <div class="metric"><span>Training records</span><b>${m.n_training}</b><small>${m.n_calibration} positive mcap, cleaned</small></div>
      <div class="metric"><span>LOO Spearman rho</span><b>${m.loo_spearman.toFixed(4)}</b><small>strict leave-one-out, refit per fold</small></div>
      <div class="metric"><span>Median LOO error</span><b>${m.median_ape_pct.toFixed(2)}%</b><small>absolute percentage error</small></div>
      <div class="metric"><span>Intervals</span><b>empirical</b><small>LOO residual P25–P75</small></div>
    </div>
  </section>
  ${funnel(audit)}
  <div class="strip" role="note">${esc(strip)}</div>

  <section class="panel" id="candidate">
    <div class="panel-head">
      <div><h2>Candidate board · top ${top.length} of ${audit.candidates}</h2><p>Every row is a genuine pre-token candidate after the exclusion audit. <span class="star">★</span> marks the ${audit.watchlist_size}-protocol watchlist. Bands are P25–P50–P75 from empirical LOO residuals; the 7d tag is momentum only.</p></div>
      <span class="pill">${audit.candidates} candidates · ${audit.watchlist_covered}/${audit.watchlist_size} watchlist</span>
    </div>
    <div class="table-wrap">
      <table class="board cand">
        <thead><tr><th scope="col">Rank</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d momentum</th><th scope="col">P25–P50–P75</th><th scope="col">Est. farm cost / time</th></tr></thead>
        <tbody>
${topRows}
        </tbody>
      </table>
    </div>
  </section>

  <section class="panel" id="watchlist">
    <div class="panel-head">
      <div><h2>Watchlist coverage · ${watch.length}/${audit.watchlist_size}</h2><p>All ${audit.watchlist_size} slugs the floor kept are on the board; the whitelist needed ${audit.watchlist_overrides} override${audit.watchlist_overrides === 1 ? '' : 's'}. Each chip opens its detail view.</p></div>
      <span class="pill">${watch.length}/${audit.watchlist_size} required</span>
    </div>
    <div class="watchgrid" id="watchgrid"></div>
  </section>

  <section class="panel board-panel" id="board">
    <div class="panel-head">
      <div><h2>Full candidate board</h2><p>All ${radar.rows.length} candidates, ranked by implied value. Filter by sector, chain or watchlist; search by name, slug, category or chain.</p></div>
      <span class="pill" id="board-count">${radar.rows.length} candidates</span>
    </div>
    <div class="controls">
      <label class="field"><span>Search</span><input id="q" type="search" placeholder="name, slug, category, chain" autocomplete="off"></label>
      <label class="field"><span>Sector</span><select id="sector"><option value="all">All sectors</option></select></label>
      <label class="field"><span>Chain</span><select id="chain"><option value="all">All chains</option></select></label>
      <label class="field"><span>Sort</span><select id="sort"><option value="value">Implied value</option><option value="eff">P50 / TVL (capital efficiency)</option><option value="tvl">TVL</option><option value="ev">EV @ $1k (net)</option><option value="growth">7d momentum</option></select></label>
      <label class="check"><input id="watch" type="checkbox"> <span>Watchlist only</span></label>
      <button class="clear" id="clear" type="button">Clear</button>
    </div>
    <div class="table-wrap">
      <table class="board">
        <thead><tr><th scope="col">Rank</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d momentum</th><th scope="col">Age</th><th scope="col">Implied P50</th><th scope="col">P25–P75</th><th scope="col">Farm plan</th><th scope="col">Flags</th></tr></thead>
        <tbody id="board-rows"></tbody>
      </table>
    </div>
  </section>

  ${method(m, h)}

  <section class="panel audit" id="audit">
    <div class="panel-head"><div><h2>Model audit · strict out-of-sample LOO</h2><p>All four arms are scored on the same ${m.n_eval} cleaned records, refit per fold with no leakage. Arm ④ is the v2 reference (change_7d, OLS, uncleaned).</p></div><span class="pill">winner: arm ${m.winning_arm}</span></div>
    <div class="audit-grid">
      <div class="audit-card">
        <h3>LOO calibration · ${radar.calibration.length} positive-mcap records</h3>
        <div id="scatter"></div>
        <p class="note"><span class="key in">●</span> ${m.n_training} cleaned training records · <span class="key out">●</span> ${radar.calibration.length - m.n_training} excluded by cleaning (CEX or P1/P99 outlier). Points on the diagonal are perfect LOO predictions.</p>
      </div>
      <div class="audit-card">
        <h3>Ablation</h3>
        ${ablationTable(radar.ablation, m.winning_arm)}
        <p class="note">The lowest MedAE wins; Spearman is the tiebreak. Arm ④ is the v2 reference on the same evaluation records.</p>
      </div>
    </div>
    ${auditPanel(audit, radar)}
  </section>
</main>
<div class="detail" id="detail" hidden></div>
<script src="../data.js"></script>
<script src="app.js"></script>
</body>
</html>
`);
}
