# V9 fix report

Baseline: `f86ca5a` (V9). Two presentation-only changes. `board.json` was not
touched: its SHA-256 is still
`c5013a12ef9675bcd58c3f637e5e881a78f8b33e19d60811db8c6b8768cf0c61`.

## 1. Candidate subtitle: keep the routed chain visible

### Rule

Implemented once for the static top 16 rows (`lib/render.ts`, `chainSummary`)
and once for the 238-row dynamic board (`dashboard/app.js`, `chainSummary`).

- `chains.length <= 2`: show the chains as before.
- `chains.length > 2`:
  - routed chain in the first two: `chains[0], chains[1] +N`;
  - routed chain outside the first two: `chains[0], primary_chain +N`;
  - `N = chains.length - 2`.

`primary_chain` is already equal to `recommended_chain` in every row
(`scripts/check.mjs:83`), so the subtitle and the last-column `via <chain>`
can no longer name different chains.

### Required examples

| Row | Chains / routed | Before | After |
|---|---|---|---|
| #1 Sentora Curator | 4 / Solana | `Ethereum, Ink` | `Ethereum, Solana +2` |
| #4 Veda | 13 / Sonic | `Ink, Ethereum` | `Ink, Sonic +11` |
| #13 Upshift | 15 / Solana | `Ethereum, Stellar` | `Ethereum, Solana +13` |
| #16 Plume Vaults | 5 / Solana | `Ethereum, Plume Mainnet` | `Ethereum, Solana +3` |

### First 16 rows, old → new subtitle

| # | Protocol | Before | After |
|---:|---|---|---|
| 1 | Sentora Curator | Risk Curators · Yield & Asset Mgmt · Ethereum, Ink | Risk Curators · Yield & Asset Mgmt · Ethereum, Solana +2 |
| 2 | Steakhouse Financial | Risk Curators · Yield & Asset Mgmt · Base, Ethereum | Risk Curators · Yield & Asset Mgmt · Base, Solana +9 |
| 3 | Gauntlet | Risk Curators · Yield & Asset Mgmt · Base, Binance | Risk Curators · Yield & Asset Mgmt · Base, Solana +12 |
| 4 | Veda | Onchain Capital Allocator · Yield & Asset Mgmt · Ink, Ethereum | Onchain Capital Allocator · Yield & Asset Mgmt · Ink, Sonic +11 |
| 5 | Lightning Network | Payments · Infra & Bridge · Bitcoin | Payments · Infra & Bridge · Bitcoin |
| 6 | Hive Protocol | Chain · Infra & Bridge · BSquared | Chain · Infra & Bridge · BSquared |
| 7 | Bittensor dTAO | Dexs · Liquidity & DEX · Bittensor | Dexs · Liquidity & DEX · Bittensor |
| 8 | RocketSwap Anubis V2 | Dexs · Liquidity & DEX · Anubis | Dexs · Liquidity & DEX · Anubis |
| 9 | USDD | CDP · Credit & Lending · Tron, Ethereum | CDP · Credit & Lending · Tron, Binance +1 |
| 10 | OnRe | RWA · Yield & Asset Mgmt · Solana | RWA · Yield & Asset Mgmt · Solana |
| 11 | Nonce Capital | Risk Curators · Yield & Asset Mgmt · Ethereum, Optimism | Risk Curators · Yield & Asset Mgmt · Ethereum, Optimism |
| 12 | BitFi Basis | Basis Trading · Yield & Asset Mgmt · Binance, Ethereum | Basis Trading · Yield & Asset Mgmt · Binance, Ethereum +5 |
| 13 | Upshift | Onchain Capital Allocator · Yield & Asset Mgmt · Ethereum, Stellar | Onchain Capital Allocator · Yield & Asset Mgmt · Ethereum, Solana +13 |
| 14 | OpenTrade | RWA · Yield & Asset Mgmt · Avalanche, Ethereum | RWA · Yield & Asset Mgmt · Avalanche, Ethereum +1 |
| 15 | Noble | Chain · Infra & Bridge · Noble | Chain · Infra & Bridge · Noble |
| 16 | Plume Vaults | RWA · Yield & Asset Mgmt · Ethereum, Plume Mainnet | RWA · Yield & Asset Mgmt · Ethereum, Solana +3 |

Rows 5–8, 10, 11 and 15 already showed every chain (`length <= 2`), so their
text is unchanged. The detail header has its own code and already lists the
full chain array; it was not changed, which is why Nonce Capital (2 chains)
looks exactly as before in figure 2.

### Geometry held at the V9 values

The longer subtitles moved the auto-layout column widths. `table.cand` now has
`table-layout:fixed` with the V9 measured widths:

| Column | Width |
|---|---:|
| Rank | 74 px |
| Protocol | 470.421875 px |
| TVL | 105.5 px |
| 7d momentum | 163.671875 px |
| P25–P50–P75 | 292.3125 px |
| Est. farm cost / time | 228.09375 px |

Measured against the V9 page at 1440 px, headless Chrome 152:

| Item | V9 | Fix |
|---|---|---|
| Table width | 1334.00 | 1334.00 |
| Header widths | 74 / 470.421875 / 105.5 / 163.671875 / 292.3125 / 228.09375 | identical |
| Row heights (first 4) | 42.50 | 42.50 |
| Subtitle height, all 16 | 13.50 (one line) | 13.50 (one line) |
| Watchlist panel bottom | 1283.59375 | 1283.59375 |
| Document height | 13601 | 13601 |

`Ethereum, Solana +13` fits on one line in the unchanged 470.421875 px column.

## 2. Route sentence: drop the duplicated “Routed to”

The FARM PLAN line is generated in `dashboard/app.js` from `recommended_chain`,
`first_chain`, `route_chain_count` and `route_savings_usd`; no value is
hard-coded.

Before:

```text
Route: Routed to Optimism (cheapest of 2 chains; saves ~$69.60 vs Ethereum).
Route: Primary chain Noble (cheapest of 1 chain).
```

After:

```text
Route: Optimism (cheapest of 2 chains; saves ~$69.60 vs Ethereum).
Route: Noble (cheapest of 1 chain).
```

Both branches now share the same `Route: <chain> (…)` shape. The `saves`
amount still comes from `usd(r.route_savings_usd)` and the chain count from
`r.route_chain_count`, so every protocol updates from its own data.

## 3. Invariants

| Item | Result |
|---|---|
| `board.json` SHA-256 | `c5013a12ef9675bcd58c3f637e5e881a78f8b33e19d60811db8c6b8768cf0c61` (unchanged) |
| Figure 1 geometry | unchanged (table above) |
| Figure 3 content | unchanged; existing `3-model-audit.jpg` kept |
| `node scripts/check.mjs` | **7,561 passed, 0 failed** |
| Assertions changed | none |
| Trio size | `index.html` 18,858 B + `app.css` 17,071 B + `app.js` 19,374 B = **55,303 B** |
| Two runs | `diff -r out-a out-b` → byte-identical; all three `board.json` copies share the SHA above |

## 4. Screenshots

| File | Bytes | Pixels |
|---|---:|---|
| `1-board.png` | 347,914 | 1440 × 1300 |
| `2-detail.png` | 322,677 | 1440 × 1440 |
| `3-model-audit.jpg` | 335,993 | 1440 × 1440 (unchanged) |

Figure 1 shows the new subtitles and all 40 watchlist chips. Figure 2 opens
Nonce Capital and shows `Route: Optimism (cheapest of 2 chains; saves ~$69.60
vs Ethereum).`
