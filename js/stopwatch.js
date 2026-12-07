import { formatDuration, startSecondTicker } from "./utils.js";
import { KEYS, getKey, setKey } from "./storage.js";

/*
 * Stopwatch state lives in storage as { startTime, elapsed, running } so it
 * survives the window closing: a running stopwatch keeps counting while
 * closed, because elapsed time is always derived from startTime.
 */

const display = document.getElementById("stopwatch");
const pauseButton = document.getElementById("pause-stopwatch");
const resetButton = document.getElementById("new-stopwatch");

let state = { startTime: 0, elapsed: 0, running: false };
let stopTicker = null;

function elapsedMs() {
  return state.running ? Date.now() - state.startTime : state.elapsed;
}

function render() {
  display.textContent = formatDuration(elapsedMs(), { showHours: true });
}

function apply(newState) {
  state = newState;
  setKey(KEYS.stopwatch, state);

  stopTicker?.();
  stopTicker = null;
  if (state.running) {
    // Tick exactly when the displayed second changes
    stopTicker = startSecondTicker(render, state.startTime);
  } else {
    render();
  }

  pauseButton.textContent = state.running ? "Pause" : "Start";
  document.body.classList.toggle("stopwatch-paused", !state.running);
}

function start(fromElapsed) {
  apply({ startTime: Date.now() - fromElapsed, elapsed: fromElapsed, running: true });
}

function pause() {
  apply({ ...state, elapsed: elapsedMs(), running: false });
}

pauseButton.addEventListener("click", () => {
  if (state.running) pause();
  else start(state.elapsed);
});

resetButton.addEventListener("click", () => start(0));

getKey(KEYS.stopwatch).then((saved) => {
  if (saved) apply(saved);
  else start(0);
});
