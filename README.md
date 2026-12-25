[![make.fun · u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc)
[![rank](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc/tanakatsu33/sol-usdc-dec25/rank.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc)
[![reward](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc/tanakatsu33/sol-usdc-dec25/reward.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc)

# Fast breadth momentum

Deterministic, long-only hourly paper-trading bot for FARTCOIN, JITOSOL, POPCAT, RAY, SOL, WETH and WIF. This is a simulation, not live execution or investment advice.

## Policy

- Seven contiguous closes establish EMA(3)/EMA(8), three- and six-bar returns. Entries require close > EMA(3) > EMA(8) and six-bar return > 0.2%.
- Rank the 40% three-bar / 60% six-bar return blend by six-bar RMS returns (0.4% floor).
- Four confirmed symbols allow four positions; two or three allow two; one or zero mean cash. Each new position targets 24.5% of equity, subject to caps, cash, minimum notional and a 60 bps estimated pool-impact budget.
- Review rank rotation every twelve bars starting at bar index six. Check EMA(8), 7% trailing-close stops and breadth reductions each bar. Six bars of cooldown follow a filled exit.
- During bars 48–66, if filled orders plus holdings are below eight, periodically exit the weakest holding. No unconfirmed probe entries are made.
- A 20% peak-equity drawdown permanently disables entries and requests liquidation. Next-open gaps and rejected orders can exceed intended risk limits.
- Missing, invalid or gapped closes restart indicator confirmation. Warm-up batches produce no orders.

All executed code ships here: `main.ts` and the unmodified kit SDK at `vendor/makefun-bars.ts`. No network, clock, environment or random reads. Orders use current account cash, not pending sale proceeds. Node 22.18+ runs `node main.ts` with the replay protocol on stdin/stdout.

See [RESULTS.md](RESULTS.md) for development checks and limitations. The final scored window is 72 unseen hourly bars; development performance is not a forecast. MIT licensed. This repository is prepared for review; publishing it does not submit it to make.fun.
