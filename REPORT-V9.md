# V9 build report

Baseline: `master` at `99c316c` (V8 addendum), `board.json` SHA-256
`fb1351639c64233c04cddcf24b6e5b7715095aea70e5c7e7a04bf7a4ff41cf1b`.

## 1. Cheapest-gas routing rule

`lib/farm.ts` already held the only gas table the entry uses. V9 does not add a
number to it:

| Tier | USD per on-chain action | Chains |
|---|---:|---|
| Ethereum L1 | 12.00 | `Ethereum` |
| L2 | 0.40 | Arbitrum, Arbitrum Nova, Optimism, Base, Polygon, Polygon zkEVM, Linea, Scroll, zkSync Era, ZKsync, Mantle, Blast, Mode, Metis, Unichain, Ink, World Chain, opBNB, Bob, ZKFair, Manta, Immutable zkEVM, ApeChain, Soneium, Swellchain |
| EVM L1 | 0.15 | Binance, BSC, BNB Chain, Avalanche, Fantom, Sonic, Gnosis, Celo, Moonbeam, Moonriver, Aurora, Cronos, Kava, Harmony, Klaytn, Kaia, Telos, Evmos, PulseChain, Oasis, Heco, OKExChain, Tomochain, Wanchain, Fuse, Dogechain |
| Solana | 0.03 | `Solana` |
| mid fallback | 0.40 | any chain not listed above |

Source: `lib/farm.ts:95` (`GAS`), `lib/farm.ts:103` (`L2`), `lib/farm.ts:109`
(`EVM_L1`), `lib/farm.ts:116` (`gasTierFor`).

**Rule.** `recommendedChainFor(chains)` (`lib/farm.ts:128`) walks the protocol's
own `chains[]`, calls `gasTierFor` for each, and keeps the strictly lowest
`gas_usd`. Ties keep the earlier chain in the array. An empty array keeps the
mid tier under the name `an unnamed chain`. There is no slug special case:
all 238 candidates use the same function.

`lib/model.ts:965` routes each row through that chain and passes it to
`planFor`, so the whole farm chain is recomputed from one source:

- `farm_cost_usd` = `onchain_actions × routed tier gas`
- every `farm_steps[].text` gas figure and chain name
- `ev[].gas_usd`, `ev[].net_usd`, `ev[].breakeven_fdv_usd`
- `farm_efficiency` (the $1,000 net-EV sort key)

New board fields: `recommended_chain`, `first_chain`, `route_chain_count`,
`route_savings_usd` (= `actions × (first-chain tier − routed tier)`, rounded to
cents). `primary_chain` now equals `recommended_chain`, so no summary can name a
different chain from the steps.

## 2. Board-wide effect

All 238 rows are scored on their cheapest listed chain. 182 already used their
first chain; **56 rows re-route** to a cheaper one.

| Measure | V8 | V9 |
|---|---:|---:|
| Rows on their cheapest chain | 182 | 238 |
| Rows that changed route | 0 | 56 |
| Total board farm cost | $5,497.70 | $2,796.09 |
| Total saving | — | **$2,701.61 (−49.1%)** |
| Rows positive at $1,000 net EV | 166 | **206** |
| Largest single saving | — | $106.65 (9 actions: Ethereum → Binance) |

Saving distribution over the 238 rows: 23 save ≥ $70, 13 save $10–70, 20 save
$0–10, 182 save $0. Routed chains: Solana 11, Binance 15, Avalanche 7, Sonic 5,
Arbitrum 3, Base 3, Monad 3, Optimism 1, plus 8 other single rows using the mid
or EVM-L1 tier.

### The four known ~$72 cases

The sealed snapshot lists more chains than the short pairs named in the spec;
the rule follows the snapshot, not the parenthetical.

| Protocol | First chain | Routed chain | V8 cost | V9 cost | Saving | $1K net EV V8 → V9 |
|---|---|---|---:|---:|---:|---:|
| Sentora Curator (#1) | Ethereum | Solana (of 4) | $72.00 | $0.18 | $71.82 | −$70.55 → +$1.27 |
| Nonce Capital (#11) | Ethereum | Optimism (of 2) | $72.00 | $2.40 | **$69.60** | −$68.86 → +$0.74 |
| Upshift (#13) | Ethereum | Solana (of 15) | $72.00 | $0.18 | $71.82 | −$68.82 → +$3.00 |
| Plume Vaults (#16) | Ethereum | Solana (of 5) | $72.00 | $0.18 | $71.82 | −$65.51 → +$6.31 |

Sentora, Upshift and Plume list Solana alongside Ethereum; at $0.03/action it is
strictly cheaper than Ink or any L2 ($0.40/action). Only Nonce is an
Ethereum → L2 route, hence the `Optimism`/`$69.60` example.

## 3. `board.json` field-level diff audit (against `99c316c`)

Compared row by row and field by field with the saved V8 board
(238 rows, same slugs in the same order, ranks 1..238 unchanged).

- **Top-level blocks:** `exclusions` and `ablation` are byte-equal to V8.
- **Rows added/removed/reordered:** none.
- **Existing fields that changed:** 7 fields on 56 rows —
  `farm_steps`, `farm_cost_usd`, `ev`, `farm_efficiency`, `primary_chain`,
  `gas_tier`, `gas_per_action`.
- **New fields:** 4 fields on all 238 rows —
  `recommended_chain`, `first_chain`, `route_chain_count`,
  `route_savings_usd`.
- **Farm fields that did not change:** `farm_minutes`, `onchain_actions`.
- **Valuation / identity fields — 0 changes:** `rank`, `slug`, `name`,
  `category`, `sector`, `chains`, `tvl_usd`, `change_7d`, `momentum_tag`,
  `mcap_usd`, `listed_at`, `age_days`, `token_status`, `watchlist`,
  `implied_value_usd`, `value_p25`, `value_p75`, `n_peers`, `peer_comps`,
  `hygiene_flags`, `family`, `family_note`, `model`.

So every changed value is on the farm-cost axis. The 56 rows that actually
re-route are the only rows whose existing values move; the other 182 rows gain
only the four route metadata fields (all already at their cheapest first chain).

New `board.json` SHA-256:
`c5013a12ef9675bcd58c3f637e5e881a78f8b33e19d60811db8c6b8768cf0c61`.

## 4. Figure 2 target: Nonce Capital (chosen from three)

All figures below are from the V9 build (routing applied).

| Target | Δ RANK | P50/TVL | $1K net EV | Route | Route saving |
|---|---:|---:|---:|---|---:|
| Plume Vaults ★ | +8 | 12.99% | +$6.31 | Ethereum → Solana | $71.82 |
| **Nonce Capital ★** | **−4** | **6.27%** | **+$0.74** | **Ethereum → Optimism** | **$69.60** |
| Noble ★ | +38 | 34.33% | +$14.36 | Noble (single chain) | $0 |

All three have a non-zero Δ RANK and a positive $1K EV after routing, so the
deciding criterion is the visible Ethereum → L2 saving. Nonce is the only one
of the three that shows exactly that (Ethereum → Optimism, ~$69.60); Plume’s
larger saving is to Solana, not an L2, and Noble lists one chain so it has no
routing story to show. Nonce’s $1K net EV also flips from −$68.86 (V8) to
+$0.74, which is the cleanest “the route changed the economics” frame.
Figure 2 therefore opens `#detail=nonce-capital`.

The detail view shows the live-computed sentence
`Routed to Optimism (cheapest of 2 chains; saves ~$69.60 vs Ethereum)`, every
step priced at $0.40/action, `Gas $2.40`, `Net +$0.74`, and
`Break-even FDV $24.7M`.

## 5. Figure 2 micro-fixes

1. **Duplicate removed.** The sentence “Compare P50 with P50/TVL…” now appears
   once, in the RANK & CAPITAL EFFICIENCY note under the cards. It was removed
   from the FARM PLAN footnote. Verified in the rendered detail DOM: exactly
   one occurrence.
2. **Share format.** The EV calculator shows `<0.001%` when the capital share
   is a positive value below 0.001%, instead of `0.000%`. Nonce now reads
   `Share <0.001%` next to `Net +$0.74`.

## 6. Figure 1 layout parity (zero height)

Measured in headless Chrome at 1440 px against the V8 geometry:

| Item | V8 | V9 |
|---|---|---|
| Candidate table width | 1334.00 | 1334.00 |
| Header widths | 74 / 470.42 / 105.5 / 163.67 / 292.31 / 228.09 | identical |
| Row heights (first 4) | 42.50 | 42.50 |
| Watchlist panel bottom | 1283.59 | 1283.59 |
| Document height | 13601 | 13601 |

The only visible change is the second line in the last column:
`32 min` → `32 min · via <chain>`. `.farmsmall .sub` gained
`white-space:nowrap`; the text fits the unchanged 228.09 px column, so there is
no wrap and no height change. Figure 1 stays at 1440×1300, with all 40
watchlist chips in frame (panel bottom 1283.59 < 1300).

## 7. Trio size

| File | Bytes |
|---|---:|
| `dashboard/index.html` | 18,840 |
| `dashboard/app.css` | 16,774 |
| `dashboard/app.js` | 19,216 |
| **Total** | **54,830** |

Under the ~56,000 B target and the 64,000 B hard cap. No file is compressed to
a single line: one rule / one statement per line is preserved.

## 8. Checks

`node scripts/check.mjs`: **7,561 passed, 0 failed** (V8: 5,894; +1,667, no
assertion removed or weakened).

Added assertions (7 per row × 238 + 1 global):

1. `recommended_chain` equals `recommendedChainFor(snapshot chains).chain`.
2. `first_chain` equals `chains[0]` (route chain when the list is empty).
3. `route_chain_count` equals `max(1, chains.length)`.
4. `primary_chain` equals `recommended_chain`.
5. `gas_per_action` equals the routed chain's tier gas.
6. `farm_cost_usd` equals `onchain_actions × gas_per_action`.
7. `route_savings_usd` equals `round(onchain_actions × (first tier − routed
   tier), 2)`.
8. At least one row routes to a cheaper chain.

No existing assertion was changed.

## 9. Reproducibility

Two fresh builds (`out-a`, `out-b`) from the same input:

- `diff -r out-a out-b` → **byte-identical**
- `diff -r out out-a` → **out matches**
- `board.json` SHA-256 in all three: `c5013a12…cf0c61`

The read-only sandbox fix is retained: every `copyFileSync` is followed by
`chmodSync(dest, 0o644)` in `main.ts`.

## 10. Screenshots

| File | Bytes | Size | Pixels |
|---|---:|---|---|
| `1-board.png` | 346,927 | 338.8 KiB | 1440 × 1300 |
| `2-detail.png` | 322,712 | 315.1 KiB | 1440 × 1440 |
| `3-model-audit.jpg` | 335,993 | 328.1 KiB | 1440 × 1440 |

All within 300–350 KB. Figure 1 shows the full Watchlist coverage card; figure 2
opens Nonce Capital with the route line, the `$1K` positive net EV and
`<0.001%` share; figure 3 is the unchanged model audit re-shot from the V9 page.
