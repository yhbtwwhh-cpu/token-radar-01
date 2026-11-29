(function () {
'use strict';
var DATA = window.RADAR;
if (!DATA) return;
var rows = DATA.rows;
var bySlug = {};
rows.forEach(function (r) { bySlug[r.slug] = r; });
var tvlRank = {};
rows.slice().sort(function (a, b) { return b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1); }).forEach(function (r, i) { tvlRank[r.slug] = i + 1; });
var watch = {};
DATA.watchlist.forEach(function (s) { watch[s] = true; });
var state = { q: '', sector: 'all', chain: 'all', sort: 'value', watch: false };
var detail = document.getElementById('detail');
var boardRows = document.getElementById('board-rows');
var boardCount = document.getElementById('board-count');
var q = document.getElementById('q');
var sector = document.getElementById('sector');
var chain = document.getElementById('chain');
var sort = document.getElementById('sort');
var watchOnly = document.getElementById('watch');
var clear = document.getElementById('clear');
function esc(s) {
return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
});
}
function usd(n) {
if (n === null || n === undefined || !isFinite(n)) return 'n/a';
var abs = Math.abs(n), sign = n < 0 ? '-' : '';
if (abs >= 1e9) return sign + '$' + (abs / 1e9).toFixed(2) + 'B';
if (abs >= 1e6) return sign + '$' + (abs / 1e6).toFixed(1) + 'M';
if (abs >= 1e3) return sign + '$' + Math.round(abs / 1e3) + 'K';
if (abs < 100) return sign + '$' + abs.toFixed(2);
return sign + '$' + Math.round(abs);
}
function usdSigned(n) { return (n >= 0 ? '+' : '') + usd(n); }
function age(d) {
if (d === null || d === undefined) return 'unknown';
return d >= 365 ? (d / 365).toFixed(1) + 'y' : Math.max(0, Math.round(d)) + 'd';
}
function moment(r) {
var cls = r.change_7d === null ? 'flat' : r.change_7d > 0.5 ? 'up' : r.change_7d < -0.5 ? 'down' : 'flat';
return '<span class="mom ' + cls + '">' + esc(r.momentum_tag) + '</span>';
}
function star(r) { return r.watchlist ? '<span class="star">★</span>' : ''; }
function flagsHtml(r) {
if (!r.hygiene_flags || r.hygiene_flags.length === 0) return '<span class="flag">clean</span>';
return r.hygiene_flags.map(function (f) {
var hot = f === 'missing_age' || f === 'null_momentum' || f === 'family_member';
return '<span class="flag' + (hot ? ' hot' : '') + '">' + esc(f) + '</span>';
}).join('');
}
function chainSummary(r) {
var list = r.chains || [];
if (list.length <= 2) return list.join(', ') || 'unnamed chain';
var primary = r.primary_chain;
var shown = list.slice(0, 2).indexOf(primary) < 0 ? [list[0], primary] : list.slice(0, 2);
return shown.join(', ') + ' +' + (list.length - 2);
}
function rowHtml(r) {
return '<tr><td class="num rank"><span class="gr">#' + r.rank + '</span>' + (r.watchlist ? '<span class="wr">watchlist</span>' : '') + '</td><td><a class="pname" href="#detail=' + encodeURIComponent(r.slug) + '"><b>' + esc(r.name) + ' ' + star(r) + '</b><span class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.sector) + ' · ' + esc(chainSummary(r)) + '</span></a></td><td class="num">' + usd(r.tvl_usd) + '</td><td>' + moment(r) + '</td><td class="num">' + age(r.age_days) + '</td><td class="num strong">' + usd(r.implied_value_usd) + '</td><td class="num sub">' + usd(r.value_p25) + '–' + usd(r.value_p75) + '</td><td class="num farmsmall">≈' + usd(r.farm_cost_usd) + '<span class="sub">' + r.farm_minutes + ' min · via ' + esc(r.recommended_chain) + '</span></td><td><div class="flags">' + flagsHtml(r) + '</div></td></tr>';
}
function fillSelect(sel, values, label) {
var html = '<option value="all">' + label + '</option>';
values.forEach(function (v) { html += '<option value="' + esc(v) + '">' + esc(v) + '</option>'; });
sel.innerHTML = html;
}
var chains = {};
rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chains[c] = (chains[c] || 0) + 1; }); });
fillSelect(sector, DATA.sectors.slice(), 'All sectors');
fillSelect(chain, Object.keys(chains).sort(), 'All chains');
var watchgrid = document.getElementById('watchgrid');
if (watchgrid) {
watchgrid.innerHTML = rows.filter(function (r) { return r.watchlist; }).map(function (r) {
return '<a href="#detail=' + encodeURIComponent(r.slug) + '">★ ' + esc(r.name) + '</a>';
}).join('');
}
function drawScatter(points) {
var w = 560, h = 360, ml = 46, mr = 14, mt = 14, mb = 34;
var vals = [];
points.forEach(function (p) { if (p.actual > 0 && p.predicted > 0) vals.push(Math.log10(p.actual), Math.log10(p.predicted)); });
var min = Math.floor(Math.min.apply(null, vals)), max = Math.ceil(Math.max.apply(null, vals));
if (!isFinite(min) || !isFinite(max) || max <= min) { min = 4; max = 10; }
if (max - min < 2) max = min + 2;
function x(v) { return ml + ((Math.log10(Math.max(v, 1)) - min) / (max - min)) * (w - ml - mr); }
function y(v) { return h - mb - ((Math.log10(Math.max(v, 1)) - min) / (max - min)) * (h - mt - mb); }
var ticks = "";
for (var t = min; t <= max; t++) {
var gx = ml + ((t - min) / (max - min)) * (w - ml - mr);
var gy = h - mb - ((t - min) / (max - min)) * (h - mt - mb);
var label = t === 0 ? "$1" : `$10^${t}`;
ticks += `<line class=grid x1=${gx.toFixed(1)} y1=${mt} x2=${gx.toFixed(1)} y2=${h - mb} /><line class=grid x1=${ml} y1=${gy.toFixed(1)} x2=${w - mr} y2=${gy.toFixed(1)} /><text class=tick x=${gx.toFixed(1)} y=${h - mb + 15} text-anchor=middle>${label}</text><text class=tick x=${ml - 6} y=${(gy + 3).toFixed(1)} text-anchor=end>${label}</text>`;
}
function path(onlyIn) {
return points.filter(function (p) { return p.actual > 0 && p.predicted > 0 && p.in_training === onlyIn; })
.map(function (p) { return `M${x(p.actual).toFixed(1)} ${y(p.predicted).toFixed(1)}h0`; }).join("");
}
var svg = `<svg class=scatter viewBox="0 0 ${w} ${h}" role=img aria-label="Leave-one-out calibration: predicted versus actual market cap, log scale"><rect class=plot x=${ml} y=${mt} width=${w - ml - mr} height=${h - mt - mb}></rect>${ticks}<line class=diag x1=${x(10 ** min).toFixed(1)} y1=${y(10 ** min).toFixed(1)} x2=${x(10 ** max).toFixed(1)} y2=${y(10 ** max).toFixed(1)}></line><path class="pts in" d="${path(true)}"></path><path class="pts out" d="${path(false)}"></path><text class=axis x=${ml + (w - ml - mr) / 2} y=${h - 3} text-anchor=middle>actual market cap (log)</text><text class=axis x=12 y=${mt + (h - mt - mb) / 2} text-anchor=middle transform="rotate(-90 12 ${mt + (h - mt - mb) / 2})">LOO predicted (log)</text></svg>`;
var el = document.getElementById("scatter");
if (el) el.innerHTML = svg;
}
drawScatter(DATA.calibration);
function filtered() {
var needle = state.q.trim().toLowerCase();
var list = rows.filter(function (r) {
if (state.sector !== 'all' && r.sector !== state.sector) return false;
if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
if (state.watch && !watch[r.slug]) return false;
if (!needle) return true;
var hay = [r.name, r.slug, r.category, r.sector, (r.chains || []).join(' ')].join(' ').toLowerCase();
return hay.indexOf(needle) >= 0;
});
list.sort(function (a, b) {
var d;
if (state.sort === 'tvl') d = b.tvl_usd - a.tvl_usd;
else if (state.sort === 'ev') d = b.farm_efficiency.net_usd - a.farm_efficiency.net_usd;
else if (state.sort === 'growth') d = (b.change_7d === null ? -1e9 : b.change_7d) - (a.change_7d === null ? -1e9 : a.change_7d);
else if (state.sort === 'eff') d = (b.tvl_usd > 0 ? b.implied_value_usd / b.tvl_usd : 0) - (a.tvl_usd > 0 ? a.implied_value_usd / a.tvl_usd : 0);
else d = a.rank - b.rank;
return d || a.rank - b.rank;
});
return list;
}
function renderBoard() {
var list = filtered();
boardRows.innerHTML = list.length === 0
? '<tr><td colspan="9" class="empty">No protocol matches those filters.</td></tr>'
: list.map(rowHtml).join('');
boardCount.textContent = list.length + ' of ' + rows.length + ' candidates';
}
function stat(label, value, note) {
return '<div class="stat"><span>' + esc(label) + '</span><b>' + value + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</div>';
}
function infoCard(label, value, note, cls) {
return '<div class="icard"><span>' + esc(label) + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</b><small>' + esc(note) + '</small></div>';
}
function formulaText() {
var m = DATA.metrics, c = m.coefficients;
if (m.model_kind === 'category_median') return 'implied multiple = median(category peers mcap/TVL)';
return 'ln(mcap) = ' + c.intercept + ' + ' + c.log_tvl + '·ln TVL' + (c.log_age !== 0 ? ' + ' + c.log_age + '·ln age' : '') + (c.log_chains !== 0 ? ' + ' + c.log_chains + '·ln chains' : '') + ' + residual';
}
function detailHtml(r) {
var max = Math.max(r.value_p75 * 1.12, r.implied_value_usd * 1.2, 1);
var left = Math.max(0, Math.min(100, (r.value_p25 / max) * 100));
var right = Math.max(left + 1, Math.min(100, (r.value_p75 / max) * 100));
var mid = Math.max(0, Math.min(100, (r.implied_value_usd / max) * 100));
var watchRank = r.watchlist ? ' · watchlist' : '';
var peers = (r.peer_comps || []).map(function (p) {
return '<tr><td><a href="#detail=' + encodeURIComponent(p.slug) + '">' + esc(p.name) + '</a></td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num">' + usd(p.mcap_usd) + '</td><td class="num">' + p.multiple.toFixed(3) + '×</td></tr>';
}).join('') || '<tr><td colspan="4" class="sub">No listed peer in this ambit.</td></tr>';
var ev = (r.ev || []).map(function (t) {
return '<tr' + (t.capital_usd === 1000 ? ' class="selected"' : '') + '><td class="num">' + usd(t.capital_usd) + '</td><td class="num">' + usd(t.expected_usd) + '</td><td class="num">' + usd(t.gas_usd) + '</td><td class="num">' + (t.gas_drag * 100).toFixed(2) + '%</td><td class="num ' + (t.net_usd >= 0 ? 'pos' : 'neg') + '">' + usdSigned(t.net_usd) + '</td><td class="num">' + usd(t.breakeven_fdv_usd) + '</td></tr>';
}).join('');
var steps = (r.farm_steps || []).map(function (s, i, all) {
var last = i === all.length - 1;
return '<li><span class="n">' + (i + 1) + '</span><span>' + esc(s) + ' <em class="step-tag ' + (last ? 'assumption' : 'template') + '">' + (last ? 'assumption' : 'template') + '</em></span></li>';
}).join('');
var flags = (r.hygiene_flags || []).map(function (f) { return '<span class="flag hot">' + esc(f) + '</span>'; }).join('') || '<span class="flag">clean</span>';
var family = r.family_note ? '<p class="note">' + esc(r.family_note) + '</p>' : '';
var routeCount = r.route_chain_count || 1;
var routeChains = routeCount + (routeCount === 1 ? ' chain' : ' chains');
var routeLine = esc(r.recommended_chain) + ' (cheapest of ' + routeChains + (r.recommended_chain === r.first_chain ? '' : '; saves ~' + usd(r.route_savings_usd) + ' vs ' + esc(r.first_chain)) + ').';
var model = r.model;
var n = (DATA.category_counts && DATA.category_counts[r.category || '']) || 0;
var tvlR = tvlRank[r.slug] || r.rank;
var delta = tvlR - r.rank;
var eff = r.tvl_usd > 0 ? (r.implied_value_usd / r.tvl_usd) * 100 : null;
var peerNote = n === 0 ? 'category n = 0: sector peers used, interval widened' : 'cleaned training records in this category';
var deltaText = delta > 0 ? '+' + delta : String(delta);
var deltaCls = delta > 0 ? 'pos' : delta < 0 ? 'neg' : '';
var rankCards = '<section class="detail-section wide"><h3>Rank &amp; capital efficiency</h3><div class="infocards">' +
infoCard('TVL rank', '#' + tvlR, 'raw TVL among board candidates') +
infoCard('Valuation rank', '#' + r.rank, 'P50 rank on this board') +
infoCard('Δ rank', deltaText, 'TVL rank → valuation rank', deltaCls) +
infoCard('Peer sample n', String(n), peerNote) +
infoCard('Capital efficiency', eff === null ? 'n/a' : eff.toFixed(1) + '%', 'P50 ÷ TVL') +
'</div><p class="note">Compare P50 with P50/TVL: the highest valuation is not the best airdrop efficiency per unit of TVL.</p>' +
(n === 0 ? '<p class="note">This category has no training peers (n = 0). The fit falls back to sector peers and the P25–P75 interval is widened.</p>' : '') +
'</section>';
return '<div class="detail-inner" role="dialog" aria-modal="true" aria-labelledby="d-title"><div class="detail-head"><div><div class="detail-rank">RANK ' + r.rank + ' OF ' + DATA.rows.length + watchRank + '</div><h2 id="d-title">' + esc(r.name) + ' ' + star(r) + '</h2><p class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.sector) + ' · ' + esc((r.chains || []).join(', ') || 'unnamed chain') + ' · pre-token</p></div><button class="close" type="button" id="d-close">Close</button></div><div class="detail-body">' +
'<section class="detail-section"><h3>Model terms · valuation band</h3><div class="stats">' +
stat('TVL', usd(r.tvl_usd)) + stat('7d momentum', esc(r.momentum_tag), 'tag only, not a model term') + stat('Age', age(r.age_days)) + stat('Listed peers', String(r.n_peers), model.adjustment_basis) +
stat('Implied multiple', model.implied_multiple.toFixed(3) + '×') + stat('Predicted log multiple', model.predicted_log_multiple.toFixed(3)) +
'</div><div class="interval"><div class="interval-track"><div class="interval-band" style="left:' + left + '%;width:' + (right - left) + '%"></div><div class="interval-mid" style="left:' + mid + '%"></div></div><div class="interval-labels"><span>P25 ' + usd(r.value_p25) + '</span><span>P50 ' + usd(r.implied_value_usd) + '</span><span>P75 ' + usd(r.value_p75) + '</span></div></div>' +
'<div class="formula small">' + esc(formulaText()) + '</div><p class="note">Real fitted coefficients (arm ' + DATA.metrics.winning_arm + '). This row: ln TVL = ' + model.log_tvl.toFixed(3) + ', ln age = ' + model.log_age.toFixed(3) + ', ln chains = ' + model.log_chains.toFixed(3) + ', category residual ' + model.category_adjustment.toFixed(3) + ', sector residual ' + model.sector_adjustment.toFixed(3) + ' (basis: ' + esc(model.adjustment_basis) + '). Age and chains are shown as context even when the winning arm did not select them.</p></section>' +
'<section class="detail-section"><h3>Peer comps · 3 listed protocols</h3><table class="peers"><thead><tr><th>Listed peer</th><th>TVL</th><th>Mcap</th><th>Multiple</th></tr></thead><tbody>' + peers + '</tbody></table><p class="note">Nearest listed peers by |ln TVL distance|, same category when it has three peers, otherwise the same sector. Version families are counted once.</p></section>' +
'<section class="detail-section"><h3>Farm plan · template vs assumption</h3><p class="route"><b>Route:</b> ' + routeLine + '</p><ol class="steps">' + steps + '</ol><p class="note">Snapshot facts: TVL, age, chains, category and 7d change. Planning assumptions: gas tier, minutes, capital, and the 5% airdrop share. ' + esc(r.recommended_chain) + ' · ' + esc(r.gas_tier) + ' · ' + usd(r.gas_per_action) + ' per on-chain action · ' + r.onchain_actions + ' actions · ' + r.farm_minutes + ' min total.</p></section>' +
'<section class="detail-section"><h3>EV matrix</h3><table class="ev"><thead><tr><th>Capital</th><th>Expected</th><th>Gas</th><th>Gas drag</th><th>Net</th><th>Break-even FDV</th></tr></thead><tbody>' + ev + '</tbody></table><div class="calc"><label>Airdrop %<input id="calc-a" type="number" min="0" max="100" step="0.5" value="5"></label><label>Capital $<input id="calc-c" type="number" min="1" step="100" value="1000"></label></div><div class="calc-out" id="calc-out"></div><p class="note">Expected = airdrop% · P50 · C/(TVL + C). Gas = on-chain actions × the recommended-chain tier gas. Break-even FDV solves expected = gas. A planning assumption, not a promise.</p></section>' +
rankCards +
'<section class="detail-section wide"><h3>Data hygiene</h3><div class="flaglist">' + flags + '</div>' + family + '<p class="note">' + esc(DATA.model_version) + '. Strict-LOO Spearman ' + DATA.metrics.loo_spearman.toFixed(4) + ', median LOO error ' + DATA.metrics.median_ape_pct.toFixed(2) + '%; P25/P75 are empirical LOO residual quantiles. Implied value is an estimate, not a price.</p></section>' +
'</div></div>';
}
function calc(r) {
var a = Number(document.getElementById('calc-a').value) / 100;
var c = Number(document.getElementById('calc-c').value);
var out = document.getElementById('calc-out');
if (!isFinite(a) || !isFinite(c) || c <= 0) { out.innerHTML = '<span>Enter a positive capital.</span>'; return; }
var share = c / (r.tvl_usd + c);
var expected = a * r.implied_value_usd * share;
var gas = r.onchain_actions * r.gas_per_action;
var net = expected - gas;
var drag = gas / c;
var be = a > 0 ? (gas * (r.tvl_usd + c)) / (a * c) : Infinity;
var sharePct = share * 100;
var shareText = sharePct > 0 && sharePct < 0.001 ? '<0.001%' : sharePct.toFixed(3) + '%';
out.innerHTML = '<span>Share <b>' + shareText + '</b></span><span>Expected <b>' + usd(expected) + '</b></span><span>Gas <b>' + usd(gas) + '</b></span><span>Net <b>' + usdSigned(net) + '</b></span><span>Drag <b>' + (drag * 100).toFixed(2) + '%</b></span><span>Break-even FDV <b>' + (isFinite(be) ? usd(be) : 'n/a') + '</b></span>';
}
function openDetail(slug) {
var r = bySlug[slug];
if (!r) return;
detail.innerHTML = detailHtml(r);
detail.hidden = false;
document.body.style.overflow = 'hidden';
var close = document.getElementById('d-close');
if (close) close.addEventListener('click', closeDetail);
document.getElementById('calc-a').addEventListener('input', function () { calc(r); });
document.getElementById('calc-c').addEventListener('input', function () { calc(r); });
calc(r);
}
function closeDetail() {
detail.hidden = true;
detail.innerHTML = '';
document.body.style.overflow = '';
if (location.hash.indexOf('#detail=') === 0) history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/^#detail=[^&]*/, ''));
}
function sync() {
q.value = state.q;
sector.value = state.sector;
chain.value = state.chain;
sort.value = state.sort;
watchOnly.checked = state.watch;
}
function applyHash() {
var raw = location.hash.replace(/^#/, '');
if (!raw) { document.body.classList.remove('audit-view', 'sector-view'); closeDetail(); return; }
if (raw === 'audit') { document.body.classList.add('audit-view'); closeDetail(); return; }
var p = new URLSearchParams(raw);
var d = p.get('detail');
if (d) { document.body.classList.remove('audit-view', 'sector-view'); openDetail(d); return; }
document.body.classList.remove('audit-view');
closeDetail();
var cat = p.get('cat');
if (cat) {
document.body.classList.add('sector-view');
state.sector = DATA.sectors.indexOf(cat) >= 0 ? cat : state.sector;
sync();
renderBoard();
} else {
document.body.classList.remove('sector-view');
}
}
q.addEventListener('input', function () { state.q = q.value; renderBoard(); });
sector.addEventListener('change', function () { state.sector = sector.value; renderBoard(); });
chain.addEventListener('change', function () { state.chain = chain.value; renderBoard(); });
sort.addEventListener('change', function () { state.sort = sort.value; renderBoard(); });
watchOnly.addEventListener('change', function () { state.watch = watchOnly.checked; renderBoard(); });
clear.addEventListener('click', function () {
state.q = ''; state.sector = 'all'; state.chain = 'all'; state.sort = 'value'; state.watch = false;
sync(); renderBoard();
});
detail.addEventListener('click', function (e) { if (e.target === detail) closeDetail(); });
window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !detail.hidden) closeDetail(); });
window.addEventListener('hashchange', applyHash);
renderBoard();
applyHash();
})();
