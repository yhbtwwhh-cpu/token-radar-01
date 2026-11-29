# V8 addendum build report

Three zero-layout tweaks from Gemini's side-by-side read of the V6/V7 first screens. Model, values and layout are untouched.

## What changed

1. **Green strip now carries β and the ablation.** The existing `.strip` line below the funnel was replaced (source: `lib/render.ts`) with:
   `Sublinear β = 0.54 (TVL ×10 → value ×3.5) · LOO ablation beats multi-feature & category-median (82.3% vs 91.8% error)`
   Both facts are in the one line: β = 0.54 is sublinear, so ×10 TVL only grows value ×10^0.54 = ×3.5; the LOO ablation beats multi-feature and category-median (82.3% vs 91.8% median error). Numbers are computed from the model (`log_tvl` 0.5429 → 0.54; 10^β → 3.5; winner MedAE 82.29% → 82.3%; category-median arm 91.81% → 91.8%). The strip stays below the funnel and was not moved above the H1.
2. **ρ no longer renders as Ρ.** The second KPI label source changed from `LOO Spearman ρ` to `LOO Spearman rho`, so under `text-transform: uppercase` it reads `LOO SPEARMAN RHO`, not `LOO SPEARMAN Ρ`. The same fix was applied to the audit ablation header (`LOO rho`).
3. **Table helper gray lifted one notch.** Added `--dim-2:#6e8795` (between `--dim #526876` and `--muted #8299a7`) and applied it to the candidate board's P25–P50–P75 band numbers, the protocol subtitle and the farm-time text, plus the full board's P25–P75 column. Colour only; font sizes and layout are unchanged, and white main numbers stay dominant.

## Single-line / framing checks

- At 1440 px the strip is one line: computed box height **31.59 px** (17.6 px line + 6+6 padding + 1+1 border), `scrollWidth 1333 = clientWidth 1333`. No wrap and no added vertical height; the previous V8 strip had the identical 31.59 px box.
- Board table geometry matches committed V8 (`a98d658`) exactly: header and first three rows return identical x/width/height/font-size/line-height/padding values.
- Figure 1 is now 1440×1300 so the whole **Watchlist coverage** card, all 40 chips included, is in frame (panel bottom ≈1283.6 px < 1300). At the old 1200 px height the chips were clipped; the taller frame stays within the caps (long side 1440, short side 1300) and does not change the page layout.

## Invariants

| Item | Result |
|---|---|
| `board.json` SHA-256 | `fb1351639c64233c04cddcf24b6e5b7715095aea70e5c7e7a04bf7a4ff41cf1b` (238 rows, watchlist 40/40, 376 excluded) |
| `scripts/check.mjs` | **5894 passed, 0 failed** |
| Two consecutive runs | `diff -r out-a out-b`: **byte-identical**; `diff -r out out-a`: **out matches** |
| Read-only sandbox fix | `chmodSync(dest, 0o644)` still follows every `copyFileSync` |

## Trio size

| File | Bytes |
|---|---:|
| `dashboard/index.html` | 18,595 |
| `dashboard/app.css` | 16,669 |
| `dashboard/app.js` | 18,699 |
| **Total** | **53,963** |

Under the ~54,000 target, with one rule / one statement per line.

## Screenshots

| File | Size | Pixels |
|---|---:|---|
| `1-board.png` | 335,924 B | 1440 × 1300 |
| `2-detail.png` | 321,245 B | 1440 × 1440 |
| `3-model-audit.jpg` | 335,993 B | 1440 × 1440 |

All three are within 300–350 KB. Figure 2 opens Steakhouse Financial and shows the rank / capital-efficiency cards; figure 3 shows the corrected `LOO RHO` header.

No model, fit, cleaning, exclusion or ranking value changed; only presentation strings and colours.
