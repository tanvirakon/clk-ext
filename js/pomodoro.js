import { padZero, startSecondTicker } from "./utils.js";
import { playAlarm } from "./sound.js";

/*
 * Pomodoro state is kept in memory only. Remaining time is derived from the
 * real clock, and phases advance on exact boundaries, so throttled timers or
 * the PC sleeping through several phases never cause drift.
 */

const PHASES = {
  work: { ms: 90 * 60 * 1000, color: "#f0c05a" },
  break: { ms: 20 * 60 * 1000, color: "#ff8a6b" },
};
const CIRCUMFERENCE = 2 * Math.PI * 90;

const timerEl = document.getElementById("pomodoro-timer");
const ring = document.getElementById("pomodoro-ring");
const cycleEl = document.getElementById("cycle-count");
const stopBtn = document.getElementById("stop-pomodoro");

let phaseStart = Date.now(); // wall-clock start of the current phase
let isBreak = false;
let cycleCount = 1;

const currentPhase = () => (isBreak ? PHASES.break : PHASES.work);

/** Long minutes ("90:00"), matching the pomodoro look */
function formatMinutes(totalSecs) {
  return `${padZero(Math.floor(totalSecs / 60))}:${padZero(totalSecs % 60)}`;
}

/** Visual changes that only happen when the phase flips */
function renderPhase() {
  ring.style.stroke = currentPhase().color;
  document.body.classList.toggle("break-mode", isBreak);
  cycleEl.textContent = `Cycle ${cycleCount}`;
}

/** Advance through every phase boundary already passed. Returns true if any. */
function advancePhases(now) {
  let advanced = false;
  while (now - phaseStart >= currentPhase().ms) {
    phaseStart += currentPhase().ms;
    if (isBreak) cycleCount++;
    isBreak = !isBreak;
    advanced = true;
  }
  return advanced;
}

function tick() {
  const now = Date.now();
  if (advancePhases(now)) {
    playAlarm();
    renderPhase();
  }

  const { ms } = currentPhase();
  const remainingMs = ms - (now - phaseStart);
  const secs = Math.max(0, Math.ceil(remainingMs / 1000));
  timerEl.textContent = formatMinutes(secs);
  ring.style.strokeDashoffset = CIRCUMFERENCE * (1 - secs / (ms / 1000));
}

renderPhase();
// Tick exactly when the displayed second changes
const stopTicker = startSecondTicker(tick, phaseStart);

stopBtn.addEventListener("click", () => {
  stopTicker();
  window.close();
});
