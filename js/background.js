import { loadIconFrames } from "./icon-animator.js";
import { KEYS, WINDOW_ID_KEYS, LEGACY_KEYS } from "./storage.js";

/*
 * Toolbar icon animation
 * ──────────────────────
 * Frames are decoded once per service-worker lifetime and cycled with a
 * setTimeout chain that honours each GIF frame's own delay. Every setIcon
 * call is an extension API call, which keeps the worker alive, so the GIF
 * is not re-decoded on every frame. The animation pauses while the user is
 * idle or the screen is locked, letting the worker sleep. A 30 s alarm is
 * only a heartbeat that restarts the loop if Chrome killed the worker.
 */

const GIF_URL = chrome.runtime.getURL("assets/jinx.gif");
const HEARTBEAT_ALARM = "iconHeartbeat";
const IDLE_THRESHOLD_SECONDS = 60;

let frames = [];
let framesPromise = null;
let frameIndex = 0;
let frameTimeout = null;
let paused = false;

function ensureFrames() {
  framesPromise ??= loadIconFrames(GIF_URL)
    .then((loaded) => {
      frames = loaded;
    })
    .catch((error) => {
      framesPromise = null; // allow a retry on the next heartbeat
      console.error("Error loading icon frames:", error);
    });
  return framesPromise;
}

function showNextFrame() {
  const frame = frames[frameIndex];
  frameIndex = (frameIndex + 1) % frames.length;
  chrome.action.setIcon({ imageData: frame.imageData }).catch((error) => {
    console.error("Error setting icon:", error);
  });
  frameTimeout = setTimeout(showNextFrame, frame.delay);
}

async function startAnimation() {
  if (paused || frameTimeout !== null) return;
  await ensureFrames();
  // Re-check: state may have changed while frames were loading
  if (paused || frameTimeout !== null || frames.length === 0) return;
  showNextFrame();
}

function stopAnimation() {
  clearTimeout(frameTimeout);
  frameTimeout = null;
}

function applyIdleState(state) {
  paused = state !== "active";
  if (paused) stopAnimation();
  else startAnimation();
}

async function syncWithIdleState() {
  applyIdleState(await chrome.idle.queryState(IDLE_THRESHOLD_SECONDS));
}

/* ── Top-level listeners (must be registered synchronously) ───── */

chrome.idle.setDetectionInterval(IDLE_THRESHOLD_SECONDS);
chrome.idle.onStateChanged.addListener(applyIdleState);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === HEARTBEAT_ALARM) syncWithIdleState();
});

// A floating window closed → forget its id; closing the timer window cancels the timer
chrome.windows.onRemoved.addListener(async (windowId) => {
  const ids = await chrome.storage.local.get(WINDOW_ID_KEYS);
  const closedKeys = WINDOW_ID_KEYS.filter((key) => ids[key] === windowId);
  if (closedKeys.length === 0) return;
  if (closedKeys.includes(KEYS.timerWindowId)) closedKeys.push(KEYS.timer);
  await chrome.storage.local.remove(closedKeys);
});

// Window ids don't survive a browser restart, so a saved timer is stale
chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.remove([KEYS.timer, ...WINDOW_ID_KEYS]);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.remove([...LEGACY_KEYS, KEYS.timer, ...WINDOW_ID_KEYS]);
});

/* ── Bootstrap ────────────────────────────────────────────────── */

chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 0.5 });
syncWithIdleState();
