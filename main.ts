import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

// All memory is derived from hello, batches and confirmed fills, never external inputs.
interface Signal {
  prices: number[];
  ema3: number;
  ema8: number;
  lastTime: number;
  trail: number;
  blockedUntil: number;
  r6: number;
  rank: number;
  ready: boolean;
}
const signals = new Map<string, Signal>();
let equityPeak = 0n;
let stopped = false;
let executed = 0;
const min = (...values: bigint[]) => values.reduce((a, b) => a < b ? a : b);
const nameOrder = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

await runBars({
  onHello(state) {
    equityPeak = state.equity;
    for (const symbol of state.symbols.keys()) signals.set(symbol, {
      prices: [], ema3: 0, ema8: 0, lastTime: -1, trail: 0,
      blockedUntil: -1, r6: 0, rank: -Infinity, ready: false,
    });
  },
  onBatch(state, batch) {
    const age = batch.seq - state.warmupBars;
    const { caps, fees } = state.hello;
    for (const fill of batch.fills) {
      if (fill.status !== 'filled') continue;
      executed++;
      const s = signals.get(fill.symbol)!;
      if (fill.side === 'buy') s.trail = 0;
      else if (!state.positions.has(fill.symbol)) {
        s.blockedUntil = batch.seq + 6;
        s.trail = 0;
      }
    }
    const bars = new Map(batch.bars.map(b => [b.symbol, b]));
    for (const [symbol, s] of signals) {
      s.ready = false;
      s.rank = -Infinity;
      s.r6 = 0;
      const bar = bars.get(symbol);
      const price = bar?.c == null ? NaN : Number(bar.c);
      if (!bar || bar.t !== batch.t || !Number.isFinite(price) || price <= 0) {
        s.prices = [];
        s.lastTime = -1;
        continue;
      }
      if (bar.t - s.lastTime !== 3_600_000) s.prices = [];
      if (!s.prices.length) s.ema3 = s.ema8 = price;
      else {
        s.ema3 += (price - s.ema3) / 2;
        s.ema8 += (price - s.ema8) * 2 / 9;
      }
      s.lastTime = bar.t;
      s.prices.push(price);
      if (s.prices.length > 7) s.prices.shift();
      if (state.positions.has(symbol)) s.trail = Math.max(s.trail, price);
      if (s.prices.length !== 7) continue;
      s.r6 = price / s.prices[0] - 1;
      const r3 = price / s.prices[3] - 1;
      const rms = Math.sqrt(s.prices.slice(1).reduce((sum, p, i) =>
        sum + (p / s.prices[i] - 1) ** 2, 0) / 6);
      s.rank = (r3 * 0.4 + s.r6 * 0.6) / Math.max(0.004, rms);
      s.ready = price > s.ema3 && s.ema3 > s.ema8 && s.r6 > 0.002;
    }
    if (state.warmingUp) return [];
    equityPeak = state.equity > equityPeak ? state.equity : equityPeak;
    if (state.equity * 100n <= equityPeak * 80n) stopped = true;

    const breadth = [...signals.values()].filter(s => s.ready).length;
    const slots = Math.min(caps.max_open_positions, breadth >= 4 ? 4 : breadth >= 2 ? 2 : 0);
    const minimum = BigInt(fees.min_notional_quote_units);
    // Breadth describes the tape; selection separately excludes unavailable entries.
    const ranking = [...signals.keys()].filter(symbol => {
      const s = signals.get(symbol)!;
      if (!s.ready) return false;
      if (state.positions.has(symbol)) return true;
      if (batch.seq < s.blockedUntil) return false;
      const depth = state.depthAt(symbol);
      if (!depth?.length || depth.some(d => d <= 0n)) return false;
      const impact = state.impactBps(symbol, minimum);
      return impact !== null && impact <= 60n;
    }).sort((a, b) => signals.get(b)!.rank - signals.get(a)!.rank || nameOrder(a, b));
    const leaders = new Set(ranking.slice(0, slots));
    const review = age >= 6 && (age - 6) % 12 === 0;
    const held = [...state.positions.keys()].sort((a, b) => {
      const x = signals.get(a)!.rank, y = signals.get(b)!.rank;
      return (x === y ? 0 : x < y ? -1 : 1) || nameOrder(a, b);
    });
    const activity = age >= 48 && age <= 66 && age % 3 === 0
      && executed + held.length < 8;
    const excess = new Set(held.slice(0, Math.max(0, held.length - slots)));
    const orders: OrderInput[] = [];
    for (const symbol of held) {
      const s = signals.get(symbol)!;
      const close = s.prices.at(-1);
      if (close === undefined || !bars.has(symbol)) continue;
      if (stopped || excess.has(symbol) || (activity && symbol === held[0])
        || close < s.ema8 || close <= s.trail * 0.93
        || (review && (s.r6 <= 0 || !leaders.has(symbol)))) {
        orders.push({ side: 'sell', symbol, qty: state.positions.get(symbol)!.qty, max_slippage_bps: 300 });
      }
    }
    // Pending sells still occupy slots; only cash already in the account is available.
    let room = slots - held.length;
    let budget = state.cash;
    for (const symbol of ranking) {
      if (stopped || room <= 0 || orders.length >= caps.max_orders_per_bar) break;
      const s = signals.get(symbol)!;
      if (!leaders.has(symbol) || state.positions.has(symbol) || batch.seq < s.blockedUntil) continue;
      const depth = state.depthAt(symbol);
      if (!depth?.length || depth.some(d => d <= 0n)) continue;
      let spend = min(budget, state.weightRoom(symbol),
        state.equity * BigInt(Math.min(2450, caps.max_weight_bps)) / 10_000n);
      const impact = state.impactBps(symbol, spend);
      if (impact === null) continue;
      if (impact > 60n) spend = spend * 60n / (impact + 1n);
      if (spend <= 0n || spend < minimum) continue;
      orders.push({ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: 300 });
      budget -= spend;
      room--;
    }
    return orders.slice(0, caps.max_orders_per_bar);
  },
});
