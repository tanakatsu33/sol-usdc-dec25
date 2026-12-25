import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const symbols = ['SOL', 'RAY', 'WIF', 'WETH'];
const account = { cash_quote_units: '10000000000', equity_quote_units: '10000000000', positions: [] };
const hello = {
  type: 'hello', protocol: 'agent-fun/bars-replay/v1', seed: '1',
  symbols: symbols.map(symbol => ({ symbol, mint: '1'.repeat(32), price_scale: 2, qty_scale: 2 })),
  capital: { quote: 'USDC', quote_scale: 6, quote_units: account.cash_quote_units },
  caps: { max_open_positions: 10, max_orders_per_bar: 16, max_weight_bps: 2500, shorts: false, leverage: false },
  fees: { fee_bps: 10, slippage_bps: 5, min_notional_quote_units: '1000000' },
  bar_interval: '1h', latency_bars: 1, first_close_ms: 3600000,
};
function batches(count = 14) {
  return Array.from({ length: count }, (_, seq) => ({
    type: 'batch', seq, t: (seq + 1) * 3600000, fills: [], account,
    bars: symbols.map(symbol => {
      const p = String(10000 + seq * 100);
      return { symbol, t: (seq + 1) * 3600000, o: p, h: p, l: p, c: p, v: null,
        o_depth: ['10000000000000'], c_depth: ['10000000000000'] };
    }),
  }));
}
function run(bs, h = hello) {
  const input = [h, ...bs, { type: 'done', seq: bs.length, reason: 'end_of_data', account }]
    .map(x => JSON.stringify(x)).join('\n') + '\n';
  const child = spawnSync(process.execPath, ['main.ts'], { input, encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  return { raw: child.stdout, replies: child.stdout.trim().split('\n').map(JSON.parse) };
}
const normal = run(batches());
assert.equal(normal.raw, run(batches()).raw);
assert(normal.replies.slice(0, 6).every(r => !r.orders.length));
assert.equal(normal.replies[6].orders.length, 4);
assert(normal.replies[6].orders.every(o => BigInt(o.notional_quote_units) <= 2450000000n));
assert(normal.replies[6].orders.reduce((s, o) => s + BigInt(o.notional_quote_units), 0n) <= 10000000000n);
assert(run(batches(), { ...hello, warmup_bars: 14 }).replies.every(r => !r.orders.length));
const gap = batches();
gap[5].bars = [];
assert(run(gap).replies.slice(0, 12).every(r => !r.orders.length));
assert.equal(run(gap).replies[12].orders.length, 4);
const zero = batches();
zero.forEach(b => b.bars.forEach(bar => { bar.c_depth = ['0']; }));
assert(run(zero).replies.every(r => !r.orders.length));
const nulls = batches();
nulls[5].bars.forEach(b => { b.c = null; });
assert(run(nulls).replies.slice(0, 12).every(r => !r.orders.length));
const half = batches();
half.forEach(b => b.bars.slice(2).forEach(bar => { bar.c = '10000'; }));
assert.equal(run(half).replies[6].orders.length, 2);
const breaker = batches();
breaker[7].account = { ...account, cash_quote_units: '7000000000', equity_quote_units: '7000000000',
  positions: [{ symbol: 'SOL', qty: '100', cost_quote_units: '100000000' }] };
const stopped = run(breaker).replies;
assert(stopped[7].orders.some(o => o.side === 'sell'));
assert(stopped.slice(8).every(r => !r.orders.length));
console.log('PASS: deterministic output, seven-close entry, caps/cash, warm-up, missing/null resets, zero depth, half breadth, latched drawdown exit');
