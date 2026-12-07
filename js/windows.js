import { getKey, setKey } from "./storage.js";

const EDGE_MARGIN = 20;
const TOP_OFFSET = 110;

/** Left/top that keep a window of `width` fully on-screen near the top-right corner */
function topRightPosition(width) {
  const availLeft = screen.availLeft ?? 0;
  const availTop = screen.availTop ?? 0;
  const availWidth = screen.availWidth ?? screen.width;
  return {
    left: Math.max(availLeft, availLeft + availWidth - width - EDGE_MARGIN),
    top: availTop + TOP_OFFSET,
  };
}

/** Focus the window stored under `idKey` if it's still open. Returns true on success. */
async function focusExisting(idKey) {
  const id = await getKey(idKey);
  if (typeof id !== "number") return false;
  try {
    await chrome.windows.update(id, { focused: true });
    return true;
  } catch {
    return false; // Window is gone
  }
}

/**
 * Open (or re-focus) a floating popup window for one of the extension pages.
 *   page         e.g. "pages/timer.html"
 *   idKey        storage key holding this kind of window's id (one window per kind)
 *   reuse        focus an already-open window of this kind instead of opening another
 */
export async function openFloatingWindow(page, { width, height, idKey, reuse = true }) {
  if (reuse && idKey && (await focusExisting(idKey))) return;

  const win = await chrome.windows.create({
    url: page,
    type: "popup",
    width,
    height,
    focused: true,
    ...topRightPosition(width),
  });

  if (idKey && typeof win?.id === "number") {
    await setKey(idKey, win.id);
  }
}
