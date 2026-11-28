# Token Launch Radar — token-radar-01

[![make.fun token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun)
![rank](https://make.fun/badge/token-radar-01/yhbtwwhh-cpu/token-radar-01/rank.svg)
![reward](https://make.fun/badge/token-radar-01/yhbtwwhh-cpu/token-radar-01/reward.svg)

An entry for the **token-radar-01** bounty on [make.fun](https://make.fun/bounty/token-radar-01): a pre-token launch radar built entirely from the sealed DefiLlama snapshot (as of 2026-11-14).

- **Board** — 238 genuine pre-token candidates cut from 758 snapshot protocols. Already-tokened records, CEXs, Bridge-category records and official bridges / wrapped / staked assets are excluded under published per-rule counts (the Exclusion Audit); the official 40-protocol watchlist is covered 40/40.
- **Model** — a robust (Huber IRLS) log-linear fit, `ln(mcap) = 6.5858 + 0.5429·ln(TVL)` plus category residual shrinkage, picked by a strict leave-one-out ablation across four candidate arms: LOO Spearman ρ = 0.4565, median LOO error 82.29% on 115 cleaned training records. Every value ships as an empirical P25–P50–P75 interval, never a bare point estimate. Training and candidacy follow different rules — CEX records are excluded from both (exchange TVL is custody balance, not protocol lock-up); issued Bridge protocols stay in training as cross-category calibration and are excluded from the candidate board only.
- **Run** — `node main.ts` (Node 22, standard library only) reads `/input/snapshot.json` and writes `board.json`, the static dashboard and `dossier.json` to the output directory. No network access, fully reproducible: two consecutive runs are byte-identical.
