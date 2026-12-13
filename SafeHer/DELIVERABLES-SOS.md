# Checkpoint 3 — SOS polish: robust arrival detection

## Problem
Live-location sharing (SOS → trusted contacts) ended automatically the instant a
**single** GPS fix landed within ~120 m of the destination. GPS routinely jumps —
a momentary erroneous fix near the destination could stop sharing while the person
was still travelling, leaving their contacts no longer watching. That is a safety
regression, not a convenience bug.

## Change
Arrival is now confirmed over **several consecutive fixes** before sharing stops:

- `SHARE_ARRIVAL_CONFIRMATIONS` (default **3**, env‑overridable): the number of
  consecutive in‑radius fixes required to declare arrival.
- `SHARE_ARRIVAL_MAX_ACCURACY_M` (default **150 m**, env‑overridable): a fix only
  counts toward — or against — the streak when it is at least this accurate.
  Fuzzier fixes are treated as **inconclusive** and leave the streak unchanged, so
  poor accuracy can neither falsely confirm nor falsely reset arrival.
- Leaving the arrival radius (on an accurate fix) **resets** the streak to 0.
- Only when the streak reaches the required count does the session end with
  `stoppedReason: 'arrival'` — identical external semantics as before
  (`arrived: true`, `active: false`), just reliable.

The update response now also returns `arrivalStreak` and `confirmationsNeeded`.

## Client
The SOS sharing watcher shows a quiet, **one‑time** "Looks like you're arriving —
confirming before sharing stops" hint while confirmations build, and clears it if
the person moves on. The existing "you reached your destination" message still
fires only when the server confirms arrival.

## Verification
- Server tests: **28/28 pass** (`node --test`), including 3 arrival tests:
  consecutive‑confirmation requirement, streak reset on leaving the radius, and
  the low‑accuracy‑fix inconclusive case.
- Client builds clean (`tsc && vite build`); `client/dist` rebuilt.

## Notes / honesty
- No fabricated data. Arrival is derived only from the device's real GPS fixes.
- Tuning is env‑configurable; defaults are conservative (3 confirmations ≈ ~12 s
  at the 4 s streaming cadence) to avoid both premature stops and long delays.
