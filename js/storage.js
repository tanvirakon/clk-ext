/*
 * chrome.storage.local is the contract between the popup, the floating
 * windows and the background worker. Every key lives here.
 *
 *   timer          { mode: "target" | "duration",
 *                    targetTime?: "HH:MM",        // target mode, for re-display only
 *                    endTime: epoch ms | null,    // running
 *                    remainingMs: ms | null }     // paused (duration mode only)
 *   stopwatch      { startTime: epoch ms, elapsed: ms, running: bool }
 *   toTime         "HH:MM" — last "to" value of the popup's difference calculator
 *   *WindowId      id of the open floating window of each kind (see windows.js)
 */

export const KEYS = Object.freeze({
  timer: "timer",
  stopwatch: "stopwatch",
  toTime: "toTime",
  timerWindowId: "timerWindowId",
  stopwatchWindowId: "stopwatchWindowId",
  pomodoroWindowId: "pomodoroWindowId",
});

export const WINDOW_ID_KEYS = [
  KEYS.timerWindowId,
  KEYS.stopwatchWindowId,
  KEYS.pomodoroWindowId,
];

/** Keys from older versions, dropped on install/update */
export const LEGACY_KEYS = [
  "targetTime",
  "customTimer",
  "customTime",
  "fromTime",
  "stopwatchRunning",
  "stopwatchStartTime",
  "stopwatchElapsed",
];

const local = () => chrome.storage.local;

export async function getKey(key) {
  const result = await local().get(key);
  return result[key];
}

export function setKey(key, value) {
  return local().set({ [key]: value });
}

export function removeKeys(keys) {
  return local().remove(keys);
}

/* ── Timer ────────────────────────────────────────────────────── */

export const getTimer = () => getKey(KEYS.timer);
export const setTimer = (timer) => setKey(KEYS.timer, timer);
export const clearTimer = () => removeKeys([KEYS.timer, KEYS.timerWindowId]);

export function isTimerPaused(timer) {
  return Boolean(timer) && timer.endTime == null;
}

export function timerRemainingMs(timer, now = Date.now()) {
  return isTimerPaused(timer) ? timer.remainingMs : timer.endTime - now;
}

/**
 * Listen for changes to one key in local storage.
 * cb(newValue, oldValue) — newValue is undefined when the key was removed.
 */
export function onKeyChange(key, cb) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && key in changes) {
      cb(changes[key].newValue, changes[key].oldValue);
    }
  });
}
