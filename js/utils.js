const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

export function calculateTimeRemaining(diff) {
  const hours = Math.floor(diff / MS_PER_HOUR);
  const minutes = Math.floor((diff % MS_PER_HOUR) / MS_PER_MINUTE);
  const seconds = Math.floor((diff % MS_PER_MINUTE) / MS_PER_SECOND);
  return { hours, minutes, seconds };
}

export function padZero(num) {
  return num.toString().padStart(2, "0");
}

export function formatTime(hours, minutes, seconds) {
  return hours > 0
    ? `${padZero(hours)}:${padZero(minutes)}:${padZero(seconds)}`
    : `${padZero(minutes)}:${padZero(seconds)}`;
}

/**
 * Format a millisecond duration.
 *  ceil       round up to the next whole second (countdowns read 00:01, not 00:00, in the last second)
 *  showHours  always include the hours field (stopwatch style)
 */
export function formatDuration(ms, { ceil = false, showHours = false } = {}) {
  const safe = Math.max(0, ms);
  const rounded = ceil
    ? Math.ceil(safe / MS_PER_SECOND) * MS_PER_SECOND
    : safe;
  const { hours, minutes, seconds } = calculateTimeRemaining(rounded);
  return showHours
    ? `${padZero(hours)}:${padZero(minutes)}:${padZero(seconds)}`
    : formatTime(hours, minutes, seconds);
}

/** Parse "HH:MM" → [hours, minutes] */
export function parseHHMM(hhmm) {
  return hhmm.split(":").map(Number);
}

/** Current local time as "HH:MM" */
export function currentHHMM(now = new Date()) {
  return `${padZero(now.getHours())}:${padZero(now.getMinutes())}`;
}

/**
 * Milliseconds until the next occurrence of a time of day.
 * A time that has already passed today (or is exactly now) means tomorrow.
 */
export function msUntilTimeOfDay(hhmm, now = Date.now()) {
  const [hours, minutes] = parseHHMM(hhmm);
  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);
  if (target.getTime() <= now) target.setDate(target.getDate() + 1);
  return target.getTime() - now;
}

/**
 * Call fn now, then on each whole-second boundary of the wall clock, so a
 * countdown/stopwatch display never skips or repeats a second and the page
 * wakes exactly once per second. Returns a stop function.
 *
 * `offset` (ms) shifts the boundary, e.g. to align ticks to a stopwatch's start time.
 */
export function startSecondTicker(fn, offset = 0) {
  let timeoutId = null;
  let stopped = false;

  const schedule = () => {
    const phase =
      (((Date.now() - offset) % MS_PER_SECOND) + MS_PER_SECOND) % MS_PER_SECOND;
    const delay = MS_PER_SECOND - phase;
    // +5ms so we land just after the boundary, not just before it
    timeoutId = setTimeout(run, delay + 5);
  };
  const run = () => {
    if (stopped) return;
    fn();
    if (!stopped) schedule();
  };

  run();
  return () => {
    stopped = true;
    clearTimeout(timeoutId);
  };
}
