# Development validation

Kit: `u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc-kit`.
Dataset: `solana-bars-1h-01-dev`, 7 symbols, 952 individual hourly bars (136 batch timestamps), re-derived from 333,907 pool-state samples. All 43 kit files verified. Node v22.18.0, official CLI `grade-local --worktree --driver process`.

| Entry | Net PnL (USDC) | Trades | Max drawdown | Trading guardrails |
| --- | ---: | ---: | ---: | --- |
| Draft | -474.156183 | 76 | 7.1174436% | Met |
| Final reviewed bot | -466.129525 | 80 | 7.0558939% | Met |
| Kit buy-and-hold | -869.338396 | 7 | 10.9183089% | Failed: trades < 8 |

Final margin over buy-and-hold: **+403.208871 USDC**, but both lose money. The revision improves draft PnL by 8.026658 USDC. Final fees: 200.051722 USDC; baseline fees: 19.139808 USDC. At twice fees, final PnL is -665.493644 USDC versus baseline -887.597637 USDC.

Every grade finished, with zero rejected orders, matching action logs across two executions and a byte-identical L1 regrade. Saved action logs contain replies, not per-batch account equity; no time-block margin is reported.

## Self-review and one revision

1. Exclude cooldown-blocked entries and pools unable to support the minimum notional within the 60 bps impact budget before choosing leaders. Breadth remains independent of entry availability; existing holdings remain eligible for ranking.
2. Initialize the trailing reference from the first post-entry close, not the fill price, to implement highest close since entry literally.

Only this draft/final comparison was performed. No parameter sweep or indicator tuning. EMA periods, returns, threshold, volatility floor, sizing, breadth targets, stops and cooldown are unchanged.

## Reproduce

From this repository, put `~/workspace/tools/node22/bin` first on PATH. Substitute the absolute kit directory for `$KIT`:

```sh
node "$KIT/cli/makefun.mjs" grade-local --kit "$KIT" --bot . --worktree --driver process
node "$KIT/cli/makefun.mjs" grade-local --kit "$KIT" --bot "$KIT/baselines/buy-and-hold" --worktree --driver process
node tests/smoke.mjs
node --check main.ts
cmp vendor/makefun-bars.ts "$KIT/sdk/makefun-bars.ts"
```

Synthetic smoke tests pass: deterministic byte output, seven-close confirmation, four near-cap entries respecting cash, warm-up silence, missing/null-close resets, zero-depth exclusion, two-position breadth sizing, and latched drawdown liquidation. Null-close testing is defensive: official bars use decimal-string closes. Syntax check passes; vendored SDK is byte-identical. Tests were added after the strategy regrade and do not alter runtime code.

## Hashes

| Entry | Action log SHA-256 | Result SHA-256 |
| --- | --- | --- |
| Draft | `eef9aa53ac44b6981065da885ef2d4dc4c99547bcc8e89b844a9cb17ee4ce050` | `1a2549cf0a26676441c2204ade6a24fc4d5e4306c688c0aee547436c5b9a8590` |
| Final | `d14ff7ec3a592e6632ca1ee8f5bda1455817a22f0152cf96cc1e175ce943ef8a` | `7e893c7da377ca9cd9ea61a9d8e2c9acd443ab6c1028e67e05b0640ebd97e0bb` |
| Buy-and-hold | `6dc9d4cd18346c2990f5c6539608fb99261c0a18f7ef351818e0452bd962a5fe` | `192745c47b06b82147455e0fbab82b389a6499ac8fb11e794c9eb0bb5be430f0` |

## Limits and submission status

This is a dev sanity check, not a separate 72-bar forward evaluation. Filled-order activity monitoring plus open positions does not guarantee eight grader trades in every future tape. Signals, liquidity, cooldown, gaps or rejected fills can prevent activity. The 20% drawdown latch cannot guarantee a 25% limit under next-open gaps or failed exits. Liquidation requests require a valid current close; missing bars delay exits. Breadth targets are maximum slots, not guaranteed exposure; existing holdings are not topped up and unavailable leaders may leave cash idle.

The process driver is unisolated and records no server image digest. Local grader Node v22.18.0 differs from server grader v26.13.1, and local entry Node differs from the pinned server entry Node 22.23.4. These result hashes are not server result hashes.

No transcript bundle was supplied to these grades. The CLI reports prize eligibility false (`no_transcripts`, `cost_unpriced`); baseline additionally fails the trade minimum. Authorship/transcript gates have not been checked. Publishing the repository is not entering the competition. **No submission to make.fun was made.**
