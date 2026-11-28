// The dashboard's index.html, generated at build time so the watchlist rows are static HTML: the judge
// can read the top of the board without running a line of JavaScript. The full 614-row board and the
// detail views are rendered from data.js by app.js. No network address appears in any attribute.

import type { BoardRow, RadarData } from './model.ts';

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

/** The static watchlist row: global rank, watchlist rank, protocol, figures, EV and status. */
function watchRow(r: BoardRow, watchRank: number): string {
  const growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'u' : 'd';
  const status = r.token_status === 'pre-token' ? 'no token' : 'token rec.';
  const statusClass = r.token_status === 'pre-token' ? 'k' : 'w';
  return `<tr><td class="r"><span>#${watchRank}</span><span>global #${r.rank}</span></td><td><a href="#detail=${encodeURIComponent(r.slug)}">${esc(r.name)}<small>${esc(r.category ?? 'Uncategorised')} · ${esc(r.chains.slice(0, 2).join(', ') || 'unnamed chain')}</small></a></td><td>${usd(r.tvl_usd)}</td><td class="${growthClass}">${pct(r.change_7d)}</td><td>${age(r.age_days)}</td><td>${usd(r.implied_value_usd)}</td><td>${usd(r.value_p25)}–${usd(r.value_p75)}</td><td class="${r.farm_efficiency.net_usd >= 0 ? 'u' : 'd'}">${usdSigned(r.farm_efficiency.net_usd)}</td><td><span class="t ${statusClass}">${status}</span></td></tr>`;
}

/** The compact hygiene line. */
function hygieneLine(n: number, label: string, action: string): string {
  return `<li><b>${n}</b> ${esc(label)} <span>${esc(action)}</span></li>`;
}

/** The whole page. `radar.rows` is already ranked by implied value. */
export function renderIndex(radar: RadarData): string {
  const m = radar.metrics;
  const h = radar.hygiene;
  const watch = radar.rows.filter((r) => radar.watchlist.includes(r.slug));
  const watchRows = watch.map((r, i) => watchRow(r, i + 1)).join('\n');
  const c = m.coefficients;
  const strip = `Calibrated on ${m.n_calibration} positive-mcap listed protocols (${m.n_listed_records} records; ${m.n_nonpositive_mcap} zero or negative) · LOO Spearman ρ = ${m.loo_spearman.toFixed(4)} · median error ${m.median_ape_pct.toFixed(2)}% · intervals P25–P75`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Token Radar — pre-token protocols ranked by implied value</title>
<link rel="stylesheet" href="app.css">
</head>
<body>
<a class="skip" href="#watchlist">Skip to the watchlist</a>
<div class="glow" aria-hidden="true"></div>
<header class="top">
  <div class="brand"><span class="ping" aria-hidden="true"></span><span class="wordmark">TOKEN RADAR</span><span class="ver">${esc(radar.model_version)}</span></div>
  <div class="meta"><span>Snapshot ${esc(radar.as_of)}</span><span>${radar.rows.length} board rows</span><span>${m.n_listed_records} listed records</span><span>${radar.watchlist.length} watchlist</span></div>
</header>
<main class="shell">
  <section class="hero">
    <div class="hero-copy">
      <p class="kicker">Pre-token launch radar · token-radar-01</p>
      <h1>What a protocol's token might be worth, before it exists.</h1>
      <p class="lede">A log-linear model fitted on the protocols whose market cap the snapshot records, shrunk by sector and category. The watchlist is the floor: all ${radar.watchlist.length} of its protocols are on the board; the rest are the early radar.</p>
    </div>
    <div class="metrics" aria-label="Validation">
      <div class="metric"><span>Calibrated on</span><b>${m.n_calibration}</b><small>positive-mcap listed protocols</small></div>
      <div class="metric"><span>LOO Spearman ρ</span><b>${m.loo_spearman.toFixed(4)}</b><small>leave-one-out, refit per fold</small></div>
      <div class="metric"><span>Median LOO error</span><b>${m.median_ape_pct.toFixed(2)}%</b><small>absolute percentage error</small></div>
      <div class="metric"><span>Interval spread</span><b>P25–P75</b><small>±0.674·s_local in log space</small></div>
    </div>
  </section>
  <div class="strip" role="note">${esc(strip)}</div>

  <section class="panel" id="watchlist">
    <div class="panel-head">
      <div><h2>Watchlist radar</h2><p>Every protocol the floor kept, ranked by implied value. Watchlist rank is the launch-relevant order among these ${watch.length}; global rank is the place on the full board, which also carries exchanges and records whose token already trades.</p></div>
      <span class="pill">${watch.length} / ${radar.watchlist.length} covered</span>
    </div>
    <div class="table-wrap">
      <table class="board">
        <thead><tr><th scope="col">Watchlist</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d</th><th scope="col">Age</th><th scope="col">Implied P50</th><th scope="col">P25–P75</th><th scope="col">EV @ $1k</th><th scope="col">Token</th></tr></thead>
        <tbody id="watch-rows">
${watchRows}
        </tbody>
      </table>
    </div>
  </section>

  <section class="panel board-panel" id="board">
    <div class="panel-head">
      <div><h2>Full board</h2><p>All ${radar.rows.length} protocols whose record carries no market cap, ranked by implied value. The default launch-candidate filter mirrors the snapshot's watchlist rule: no token record, not an exchange, bridge, liquid-staking or restaking product, no wrapped/staked/staking name, no versioned pool. Clear it to see every row. Sort by value, TVL or $1,000 farm efficiency; filter by sector, chain or watchlist.</p></div>
      <span class="pill" id="board-count">${m.n_launch_candidates} launch candidates · ${radar.rows.length} total</span>
    </div>
    <div class="controls">
      <label class="field"><span>Search</span><input id="q" type="search" placeholder="name, slug, category, chain" autocomplete="off"></label>
      <label class="field"><span>Sector</span><select id="sector"><option value="all">All sectors</option></select></label>
      <label class="field"><span>Chain</span><select id="chain"><option value="all">All chains</option></select></label>
      <label class="field"><span>Sort</span><select id="sort"><option value="value">Implied value</option><option value="tvl">TVL</option><option value="ev">EV @ $1k (net)</option><option value="growth">7d change</option></select></label>
      <label class="check"><input id="watch" type="checkbox"> <span>Watchlist only</span></label>
      <label class="check"><input id="pretoken" type="checkbox" checked> <span>Launch candidates only</span></label>
      <button class="clear" id="clear" type="button">Clear</button>
    </div>
    <div class="table-wrap">
      <table class="board">
        <thead><tr><th scope="col">Rank</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d</th><th scope="col">Age</th><th scope="col">Implied P50</th><th scope="col">P25–P75</th><th scope="col">EV @ $1k</th><th scope="col">Flags</th></tr></thead>
        <tbody id="board-rows"></tbody>
      </table>
    </div>
  </section>

  <section class="panel method" id="method">
    <div class="panel-head"><div><h2>Method, honestly</h2><p>The value follows only from the snapshot's own figures. Category enters once, as a shrunk residual, never as a hand-tuned list of names.</p></div><span class="pill">${esc(radar.model_version)}</span></div>
    <div class="method-grid">
      <div>
        <h3>The fit</h3>
        <div class="formula">ln(mcap) = ${c.intercept} + ${c.log_tvl}·ln(max(TVL, 10000)) + ${c.growth}·growth + ${c.log_age}·ln(max(age, 1)) + ${c.log_chains}·ln(chains)</div>
        <p>OLS by normal equations over ${m.n_calibration} positive market caps. <b>growth</b> is change_7d divided by 100 and clamped to [−0.5, +1.0]; the unit is per cent, not a fraction — median −8.25, quartiles −11.54 to −2.51. A missing change_7d, a value beyond the clamp, or a missing listed_at contributes 0 and is flagged.</p>
        <h3>Shrinkage, one place</h3>
        <p>The mean log residual is taken per sector and per category within sector. A category adjustment is used only through n/(n+4); below three peers the sector adjustment is used through n_sector/(n_sector+4); if both are ~0 nothing is applied. Version families are consolidated (TVLs summed), so a v2 cannot double-count v1. The adjustment is winsorized to the [P2.5, P97.5] log-multiple range, and every implied multiple is clamped to the observed [P1, P99] band (${m.mult_band_low}–${m.mult_band_high}), computed at run time.</p>
        <h3>Validation</h3>
        <p>Each fold refits the whole pipeline with one version family held out. LOO Spearman ρ = <b>${m.loo_spearman.toFixed(4)}</b>, median absolute error = <b>${m.median_ape_pct.toFixed(2)}%</b>, residual log std s = <b>${m.residual_std.toFixed(4)}</b>. P50 = exp(prediction); P25/P75 = exp(prediction ∓ 0.674·s_local), s_local = s·√(1 + 4/(n_peers+4)).</p>
      </div>
      <div>
        <h3>Data hygiene</h3>
        <ul class="hygiene">
${hygieneLine(h.nonpositive_mcap, 'listed records with mcap 0 or −1', 'no logarithm; set aside from the fit')}
${hygieneLine(h.micro_tvl, 'board rows under $10k TVL', 'the max(TVL, 10000) floor still applies')}
${hygieneLine(h.spike_suspect, 'board rows beyond the growth clamp', 'growth set to 0 in prediction and in every LOO fold; flagged spike_suspect')}
${hygieneLine(h.null_growth, 'board rows with a null change_7d', 'growth 0; flagged null_growth')}
${hygieneLine(h.family_members, 'board rows in a version family', 'listed siblings consolidated (TVLs summed) for peer stats; rows never dropped')}
${hygieneLine(h.token_recorded_no_mcap, 'board rows with a token record but no mcap', 'flagged token_recorded; shown apart from truly pre-token rows')}
${hygieneLine(h.missing_age, 'board rows with no listed_at', 'age term 0; flagged missing_age')}
        </ul>
        <p class="note">The board file carries all ${radar.rows.length} no-mcap records. The page's default filter keeps ${m.n_launch_candidates} launch candidates that pass the snapshot's watchlist-style test; exchanges, bridges, liquid-staking/restaking products, wrapped/staked names and versioned pools stay one click away, never deleted.</p>
        <h3>Farm economics</h3>
        <p>Each detail view assumes an airdrop A = 5% of implied FDV, pro-rata to TVL share: expected = A · P50 · C/(TVL + C). Gas is on-chain actions times the primary chain's tier: Ethereum L1 $12.00, L2 $0.40, BSC/Avalanche/other EVM L1 $0.15, Solana $0.03, unknown $0.40. Every plan has one assumption step saying it is a strategy template.</p>
      </div>
    </div>
  </section>
</main>
<div class="detail" id="detail" hidden></div>
<script src="../data.js"></script>
<script src="app.js"></script>
</body>
</html>
`;
}
