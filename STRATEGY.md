# BTC 24h race bot — strategy note

Slow EMA trend rider, long only, full size, one symbol (CBBTC/USDC).

- Enter full long when EMA(30) is >20 bps above EMA(90); exit fully when it is
  >20 bps below. Symmetric 20 bps hysteresis.
- Trailing stop 120 bps below the peak close since entry.
- At most one order per bar; max slippage 300 bps.

Backtest on the published dev window (1,440 bars, BTC +2.87%), simulator mirroring
the harness fill model (4 bps fee + 2 bps slippage + ~10 bps impact per full-size
leg, ~32 bps per round trip):

- This bot: net +$32.00, 2 trades, $3.77 fees, 1.15% max drawdown.
- Buy-and-hold: +$25.26, 1 trade.
- EMA 5/20, no threshold (74 trades): -$102.53 — fees eat the edge.
- Trailing-return L=15/T=10 (74 trades): -$120.77.
- EMA 30/90, early exit in=20/out=5: +$2.32 — asymmetric exits whipsaw.

Conclusion: on this market, frequency loses to fees. The threshold stays wide and
symmetric; the trailing stop (120 bps) never fired on dev and is insurance for the
unseen race window only. The bot rides uptrends, sits in cash in downtrends, and
re-enters when momentum re-confirms. See `main.ts` header for the full reasoning.
