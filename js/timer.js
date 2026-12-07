import { formatDuration, startSecondTicker } from "./utils.js";
import {
  KEYS,
  getTimer,
  setTimer,
  removeKeys,
  isTimerPaused,
  timerRemainingMs,
  onKeyChange,
} from "./storage.js";
import { playAlarm } from "./sound.js";

/*
 * Floating timer window. State comes from the `timer` storage key (see
 * storage.js); remaining time is always derived from the clock.
 * The window id is stored by windows.js; background.js cancels the timer
 * when this window closes.
 */

const WINDOW_HEIGHT = { duration: 150, target: 130 };

const timerElement = document.getElementById("timer");

let timer = null;
let stopTicker = null;
let finished = false;
let pauseButton = null;

async function resizeWindow(mode) {
  try {
    const win = await chrome.windows.getCurrent();
    await chrome.windows.update(win.id, { height: WINDOW_HEIGHT[mode] });
  } catch (error) {
    console.error("Unable to resize the timer window:", error);
  }
}

function createPauseButton() {
  pauseButton = document.createElement("button");
  pauseButton.id = "pauseButton";
  pauseButton.addEventListener("click", togglePause);
  timerElement.after(pauseButton);
  updatePauseButton();
}

function updatePauseButton() {
  if (!pauseButton) return;
  const paused = isTimerPaused(timer);
  pauseButton.textContent = paused ? "Resume" : "Pause";
  pauseButton.classList.toggle("paused", paused);
}

function togglePause() {
  if (finished || !timer) return;

  const now = Date.now();
  timer = isTimerPaused(timer)
    ? { ...timer, endTime: now + timer.remainingMs, remainingMs: null }
    : { ...timer, endTime: null, remainingMs: Math.max(0, timer.endTime - now) };

  setTimer(timer);
  updatePauseButton();
  restartTicker();
}

function finish() {
  finished = true;
  stopTicker?.();

  timerElement.textContent = "Time is up!";
  document.body.style.background = "rgba(220, 53, 69, 0.9)";
  // (not `hidden`: the page CSS sets display:block on the button)
  if (pauseButton) pauseButton.style.display = "none";

  playAlarm();

  // Done — clear it so the popup no longer shows it (window id stays until close)
  removeKeys(KEYS.timer);
}

function render() {
  if (finished || !timer) return;

  const remaining = timerRemainingMs(timer);
  if (remaining <= 0) {
    finish();
    return;
  }
  timerElement.textContent = formatDuration(remaining, { ceil: true });
}

/** Tick once per displayed second; a paused timer needs no ticking at all */
function restartTicker() {
  stopTicker?.();
  stopTicker = null;
  if (isTimerPaused(timer)) {
    render();
    return;
  }
  // Align ticks to the moments the displayed (rounded-up) second changes
  stopTicker = startSecondTicker(render, timer.endTime);
}

// Cancelled elsewhere (popup Reset / new timer) → close this window
onKeyChange(KEYS.timer, (newValue) => {
  if (!finished && newValue === undefined) window.close();
});

async function init() {
  timer = await getTimer();
  if (!timer) {
    // Nothing to show (e.g. window restored after the timer was cleared)
    window.close();
    return;
  }

  window.focus();
  if (timer.mode === "duration") createPauseButton();
  resizeWindow(timer.mode);
  restartTicker();
}

init();
