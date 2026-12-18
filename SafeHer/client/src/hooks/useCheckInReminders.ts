import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isCheckInDue,
  intervalMsFromMinutes,
  type CheckInConfig
} from '../services/checkIn';

// Journey check-in reminders (Phase 3.6).
//
// While a journey is being shared, this hook raises `due` every `intervalMin`
// minutes until the traveller acknowledges. It only surfaces a prompt — the UI
// decides how to show it and what "I'm OK" / "Send SOS" do. No message is sent
// from here.

export interface UseCheckInRemindersArgs {
  enabled: boolean;
  intervalMin?: number;      // default 10 minutes
  startMs?: number;          // journey start (defaults to when enabled flips true)
  onDue?: () => void;        // fired once each time a reminder becomes due
}

export interface UseCheckInRemindersResult {
  due: boolean;              // a reminder is waiting to be acknowledged
  lastCheckInMs: number | null;
  acknowledge: () => void;   // traveller confirmed she is OK — reset the timer
}

export function useCheckInReminders({
  enabled,
  intervalMin = 10,
  startMs,
  onDue
}: UseCheckInRemindersArgs): UseCheckInRemindersResult {
  const [due, setDue] = useState(false);
  const [lastCheckInMs, setLastCheckInMs] = useState<number | null>(null);
  const startRef = useRef<number>(startMs ?? Date.now());

  const acknowledge = useCallback(() => {
    setLastCheckInMs(Date.now());
    setDue(false);
  }, []);

  useEffect(() => {
    if (enabled) startRef.current = startMs ?? Date.now();
  }, [enabled, startMs]);

  useEffect(() => {
    if (!enabled) {
      setDue(false);
      setLastCheckInMs(null);
      startRef.current = startMs ?? Date.now();
      return;
    }
    const intervalMs = intervalMsFromMinutes(intervalMin);
    const check = () => {
      const config: CheckInConfig = { startMs: startRef.current, intervalMs, lastCheckInMs };
      if (isCheckInDue(Date.now(), config)) {
        setDue((already) => {
          if (!already) onDue?.();
          return true;
        });
      }
    };
    const id = window.setInterval(check, 15000); // light poll; exact second doesn't matter
    check();
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, intervalMin, lastCheckInMs, startMs]);

  return { due, lastCheckInMs, acknowledge };
}
