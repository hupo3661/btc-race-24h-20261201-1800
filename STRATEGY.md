# BTC 24h race bot — strategy note

Slow EMA trend rider, long only, full size, one symbol (CBBTC/USDC).

- Enter full long when EMA(30) is >20 bps above EMA(90); exit fully when it is
  >20 bps below. Symmetric 20 bps hysteresis.
- Trailing stop 120 bps below the peak close since entry.
- Sticky stop exits (added 2026-12-02, revision of the original entry): a
  trailing-stop exit arms a reclaim gate — the bot re-enters only once price
  has reclaimed the close it stopped out at, with the EMA gap still >20 bps.
  The old level-triggered entry would re-buy the next bar after a stop-out
  (gap still >20 bps) and churn stop-out/re-buy cycles at ~32 bps a round
  trip in a grinding slide. The gate clears if the trend fully reverses
  while flat (gap < −20 bps), so a fresh uptrend never has to reclaim the
  old trend's stop-out high. An EMA-reversal exit does not arm the gate —
  the signal has already reset. The stop never fired on the dev window, so
  this changes nothing there; it is insurance for the unseen race window.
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
unseen race window only — as of the 2026-12-02 revision it is sticky insurance:
a stop-out now arms a reclaim gate (re-enter only after price reclaims the
stop-out close), so the stop cannot become a churn trigger in the race window.
Verified with the kit grader after the revision: net +$32.00, 2 trades, $0.81
fees, 1.10% max drawdown, two runs byte-for-byte identical — same score as
before the revision, since the stop never fires on dev. The bot rides uptrends, sits in cash in downtrends, and
re-enters when momentum re-confirms. See `main.ts` header for the full reasoning.
