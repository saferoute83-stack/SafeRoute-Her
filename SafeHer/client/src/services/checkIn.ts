// Journey check-in reminder logic (pure, testable).
//
// During a shared journey the app can gently remind the traveller to confirm
// she is OK every N minutes. This module holds only the timing maths; the hook
// (useCheckInReminders) drives it with a timer and the UI shows the prompt.
// Nothing here sends a message or claims anything was delivered.

export interface CheckInConfig {
  startMs: number;          // when the journey/sharing started
  intervalMs: number;       // how often to prompt
  lastCheckInMs?: number | null; // when the traveller last confirmed (null = never)
}

// Absolute time the next reminder is due: one interval after the last check-in
// (or after the start when there has been none yet).
export function nextCheckInAt({ startMs, intervalMs, lastCheckInMs }: CheckInConfig): number {
  const base = typeof lastCheckInMs === 'number' ? lastCheckInMs : startMs;
  return base + intervalMs;
}

// Milliseconds until the next reminder (0 when it is already due).
export function msUntilNextCheckIn(now: number, config: CheckInConfig): number {
  return Math.max(0, nextCheckInAt(config) - now);
}

// Whether a reminder is due at `now`.
export function isCheckInDue(now: number, config: CheckInConfig): boolean {
  return now >= nextCheckInAt(config);
}

// Normalise a minutes value to a safe interval (minimum 1 minute).
export function intervalMsFromMinutes(minutes: number): number {
  const m = Number.isFinite(minutes) && minutes > 0 ? minutes : 10;
  return Math.max(1, Math.round(m)) * 60 * 1000;
}
