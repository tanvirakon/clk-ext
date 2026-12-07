import "./dev-shim.js"; // must stay first: mocks chrome.* when opened outside the extension
import {
  calculateTimeRemaining,
  currentHHMM,
  formatDuration,
  msUntilTimeOfDay,
  parseHHMM,
  startSecondTicker,
} from "./utils.js";
import { initTimePicker } from "./time-picker.js";
import {
  KEYS,
  getKey,
  setKey,
  getTimer,
  setTimer,
  clearTimer,
  isTimerPaused,
  timerRemainingMs,
  onKeyChange,
} from "./storage.js";
import { openFloatingWindow } from "./windows.js";

/*
 * The popup never runs timers itself: it writes state to storage, opens a
 * floating window, and closes. See storage.js for the storage contract.
 */

const WINDOWS = {
  timer: { page: "pages/timer.html", width: 180, height: 170, idKey: KEYS.timerWindowId },
  stopwatch: { page: "pages/stopwatch.html", width: 210, height: 200, idKey: KEYS.stopwatchWindowId },
  pomodoro: { page: "pages/pomodoro.html", width: 200, height: 380, idKey: KEYS.pomodoroWindowId },
};

const $ = (id) => document.getElementById(id);

const targetTimeInput = $("target-time");
const customTimeInput = $("custom-time");
const countdownElement = $("countdown");
const fromTimeInput = $("from-time");
const toTimeInput = $("to-time");
const timeDifferenceElement = $("time-difference");

initTimePicker(targetTimeInput, { title: "Target Time" });
initTimePicker(fromTimeInput, { title: "From Time" });
initTimePicker(toTimeInput, { title: "To Time" });

/* ── Countdown display ────────────────────────────────────────── */

let activeTimer = null; // mirror of the `timer` storage key

function renderCountdown() {
  if (activeTimer) {
    const remaining = timerRemainingMs(activeTimer);
    countdownElement.textContent =
      remaining <= 0
        ? "Time is up!"
        : formatDuration(remaining, { ceil: true }) +
          (isTimerPaused(activeTimer) ? " (paused)" : "");
    return;
  }

  // No timer running: preview whatever is being entered
  const targetTime = targetTimeInput.value;
  const customMinutes = parseFloat(customTimeInput.value);
  if (targetTime) {
    countdownElement.textContent = formatDuration(msUntilTimeOfDay(targetTime), { ceil: true });
  } else if (customMinutes > 0) {
    countdownElement.textContent = formatDuration(customMinutes * 60000, { ceil: true });
  } else {
    countdownElement.textContent = "";
  }
}

function applyTimer(timer) {
  activeTimer = timer || null;
  if (activeTimer?.mode === "target") targetTimeInput.value = activeTimer.targetTime;
  renderCountdown();
}

targetTimeInput.addEventListener("change", renderCountdown);
customTimeInput.addEventListener("input", renderCountdown);

// Stay in sync when the timer finishes, pauses or is cancelled
onKeyChange(KEYS.timer, (timer) => {
  if (!timer) {
    targetTimeInput.value = "";
    customTimeInput.value = "";
  }
  applyTimer(timer);
});

getTimer().then(applyTimer);
startSecondTicker(renderCountdown);

/* ── Timer actions ────────────────────────────────────────────── */

// Stop any running timer. State is cleared *before* the window closes, so
// background.js's onRemoved handler can't race and wipe a newly set timer.
async function cancelActiveTimer() {
  const windowId = await getKey(KEYS.timerWindowId);
  await clearTimer();
  if (typeof windowId === "number") {
    await chrome.windows.remove(windowId).catch(() => {});
  }
}

$("reset-timer").addEventListener("click", async () => {
  await cancelActiveTimer();
  targetTimeInput.value = "";
  customTimeInput.value = "";
  applyTimer(null);
});

$("set-timer").addEventListener("click", async () => {
  const targetTime = targetTimeInput.value;
  const customMinutes = parseFloat(customTimeInput.value);
  if (!targetTime && !(customMinutes > 0)) return;

  // Only one timer at a time — replace whatever was running
  await cancelActiveTimer();

  // The end time is fixed now, so a timer that elapses while the PC sleeps
  // still rings on wake instead of rolling over to tomorrow
  const now = Date.now();
  const timer = targetTime
    ? { mode: "target", targetTime, endTime: now + msUntilTimeOfDay(targetTime, now), remainingMs: null }
    : { mode: "duration", endTime: now + customMinutes * 60000, remainingMs: null };

  // State must be saved before the window opens, or timer.js finds nothing
  await setTimer(timer);
  await openWindow("timer", { reuse: false });
});

async function openWindow(kind, options = {}) {
  const { page, ...rest } = WINDOWS[kind];
  await openFloatingWindow(page, { ...rest, ...options });
  window.close();
}

$("start-stopwatch").addEventListener("click", () => openWindow("stopwatch"));
$("start-pomodoro").addEventListener("click", () => openWindow("pomodoro"));

/* ── Time difference calculator ───────────────────────────────── */

function renderTimeDifference() {
  const fromTime = fromTimeInput.value;
  const toTime = toTimeInput.value;
  if (!fromTime || !toTime) return;

  const [fromH, fromM] = parseHHMM(fromTime);
  const [toH, toM] = parseHHMM(toTime);
  // "to" earlier than "from" means the next day
  let diffMinutes = toH * 60 + toM - (fromH * 60 + fromM);
  if (diffMinutes < 0) diffMinutes += 24 * 60;

  const { hours, minutes } = calculateTimeRemaining(diffMinutes * 60000);
  timeDifferenceElement.textContent =
    `${hours} hour${hours !== 1 ? "s" : ""} ${minutes} minute${minutes !== 1 ? "s" : ""}`;
}

fromTimeInput.addEventListener("change", renderTimeDifference);
toTimeInput.addEventListener("change", () => {
  setKey(KEYS.toTime, toTimeInput.value);
  renderTimeDifference();
});

// "From" always starts at the current time; "to" is remembered
fromTimeInput.value = currentHHMM();
getKey(KEYS.toTime).then((toTime) => {
  if (toTime) {
    toTimeInput.value = toTime;
    renderTimeDifference();
  }
});
