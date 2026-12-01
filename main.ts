// Slow EMA trend rider for btc-race-24h-20261201-1800 (bars-replay/v1, CBBTC/USDC).
//
// Strategy (3 rules, all deterministic, no clock / randomness / environment):
//   1. Trend filter: EMA(30) vs EMA(90) on minute closes. Go full long when the fast
//      EMA sits more than 20 bps above the slow one; exit fully when it sits more than
//      20 bps below. Symmetric 20 bps hysteresis on both sides.
//   2. Trailing stop: once long, track the peak close since entry; exit fully if price
//      falls 120 bps below that peak (locks in a run, caps a reversal).
//   3. Full size, long only: every buy spends all cash, every sell sells the whole
//      position. One symbol, one position, at most one order per bar.
//
// Why slow, not fast: the dev window (1,440 bars, BTC +2.87%) was backtested with a
// simulator mirroring the harness fill model (4 bps fee + 2 bps slippage + ~10 bps
// impact per full-size leg, ~32 bps per round trip). High-frequency variants lose to
// fees: EMA 5/20, no threshold, 74 trades -> net -$102.53; trailing-return L=15/T=10,
// 74 trades -> -$120.77. The slow family wins: EMA 30/90, 20 bps threshold, 2 trades
// -> net +$32.00 (fees $3.77, max drawdown 1.15%); buy-and-hold on the same window
// makes +$25.26. Early-exit (asymmetric) thresholds also lose: EMA 30/90 in=20/out=5
// drops to +$2.32. So the threshold stays symmetric and wide, and the trade count
// stays low. The 120 bps trailing stop never fired on the dev window (identical
// +$32.00 with or without it); it is insurance for the unseen race window only.
// The bot is a trend rider: it rides an uptrend, sits in cash in a downtrend, and
// re-enters whenever the fast EMA re-confirms above the slow one by 20 bps.

import { runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const FAST_SPAN = 30;
const SLOW_SPAN = 90;
const THRESHOLD_BPS = 20; // symmetric entry/exit hysteresis, in basis points
const TRAIL_STOP_BPS = 120; // exit if price falls this far below the peak since entry
const MAX_SLIPPAGE_BPS = 300; // 3%: wide enough for 1-min BTC moves, still a bound
const MIN_BARS = 5; // need a few closes before the EMAs mean anything

const fastAlpha = 2 / (FAST_SPAN + 1);
const slowAlpha = 2 / (SLOW_SPAN + 1);

let emaFast: number | null = null;
let emaSlow: number | null = null;
let peakSinceEntry: number | null = null;
let barsSeen = 0;

function closeUsdc(state: BarsState): number | null {
  const c = state.close(SYMBOL);
  if (c === null) return null;
  return Number(c) / 1e5; // price_scale 5
}

await runBars({
  onBatch(state, _batch) {
    const close = closeUsdc(state);
    if (close === null) return [];
    barsSeen += 1;
    emaFast = emaFast === null ? close : fastAlpha * close + (1 - fastAlpha) * emaFast;
    emaSlow = emaSlow === null ? close : slowAlpha * close + (1 - slowAlpha) * emaSlow;

    if (state.warmingUp || barsSeen < MIN_BARS) return [];

    const gapBps = ((emaFast - emaSlow) / emaSlow) * 1e4;
    const pos = state.positions.get(SYMBOL);

    if (pos === undefined) {
      if (gapBps > THRESHOLD_BPS) {
        const room = state.weightRoom(SYMBOL);
        const spend = state.cash < room ? state.cash : room;
        if (spend < BigInt(state.hello.fees.min_notional_quote_units)) return [];
        peakSinceEntry = close;
        return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: spend, max_slippage_bps: MAX_SLIPPAGE_BPS }];
      }
      return [];
    }

    // Long: update the trailing peak, exit on stop or on trend reversal.
    if (peakSinceEntry === null || close > peakSinceEntry) peakSinceEntry = close;
    const drawdownBps = ((peakSinceEntry - close) / peakSinceEntry) * 1e4;
    if (drawdownBps >= TRAIL_STOP_BPS || gapBps < -THRESHOLD_BPS) {
      peakSinceEntry = null;
      return [{ side: 'sell', symbol: SYMBOL, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  },
  onDone(_state, _done) {
    // Nothing to do: the harness flattens any open position at the last close.
  },
});
