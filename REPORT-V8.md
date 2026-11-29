# V8 build report

## What shipped

- **Figure 1 (board first screen) is V6 again.** The candidate table keeps V6's
  column count, order, row height, spacing, padding and font sizes. No Δ Rank,
  peer `n`, P50/TVL, summary bar or new block sits above or inside the board
  rows. The only first-screen change is one seven-word clause folded into the
  existing `.strip` line: `sublinear β = 0.54 on TVL`. Same element, same line,
  no added height.
- **The V7 information moved into the detail view.** A new “Rank & capital
  efficiency” block sits directly below the EV calculator: separate cards for
  TVL rank, valuation rank, Δ rank (TVL rank → valuation rank), peer sample `n`
  and P50/TVL. When `n = 0`, the card says the fit fell back to sector peers and
  the interval was widened; a second note repeats that sentence. The farm-plan
  note keeps the key line: compare P50 with P50/TVL; the highest valuation is
  not the best airdrop efficiency per unit of TVL.
- **Optional control added.** The existing Sort select gained a
  “P50 / TVL (capital efficiency)” option. The default remains “Implied value”,
  and the first render is unchanged.

## Invariants

| Item | Result |
|---|---|
| `board.json` SHA-256 | `fb1351639c64233c04cddcf24b6e5b7715095aea70e5c7e7a04bf7a4ff41cf1b` (byte-identical to V6) |
| Board rows / cut | 238 rows · watchlist 40/40 · 376 excluded |
| `scripts/check.mjs` | **5894 passed, 0 failed** |
| Two consecutive runs | `diff -r` on two fresh output dirs: **byte-identical** |
| Read-only sandbox fix | `chmodSync(dest, 0o644)` still follows every `copyFileSync` |
| First-screen parity | computed table/header/row boxes, fonts, line-heights and paddings compared against the V6 page at 1440 px: **identical** |

## Trio size

| File | Bytes |
|---|---:|
| `dashboard/index.html` | 18,633 |
| `dashboard/app.css` | 16,564 |
| `dashboard/app.js` | 18,699 |
| **Total** | **53,896** |

Under the ~54,000 target, with no layout change and no single-line code blob.
Compression is lossless and keeps one rule / one statement per line: comments
and redundant whitespace were removed; the generated page drops indentation,
optional end tags and quotes on simple attributes; the 128-point calibration
SVG and the 40 watchlist chips are drawn by `app.js` from `data.js` instead of
being repeated as static markup. The board page itself does not depend on either
of those client-side blocks.

## Screenshots

| File | Size | Pixels |
|---|---:|---|
| `1-board.png` | 307,950 B | 1440 × 1200 |
| `2-detail.png` | 320,137 B | 1440 × 1440 |
| `3-model-audit.jpg` | 336,248 B | 1440 × 1440 |

Figure 2 opens Steakhouse Financial and shows the new rank/efficiency cards.

## V7 element destinations

1. **Δ Rank / TVL rank** → detail card (`RANK & CAPITAL EFFICIENCY`), removed
   from the board rows.
2. **Peer `n` and P50/TVL %** → two detail cards (`PEER SAMPLE N`,
   `CAPITAL EFFICIENCY`), removed from the board rows.
3. **β summary bar** → merged into V6's existing one-line `.strip` as
   `sublinear β = 0.54 on TVL`; no new bar.

No model, fit, cleaning, exclusion or ranking value changed.
