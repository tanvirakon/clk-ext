import { decodeGif } from "./gif-decoder.js";

/*
 * Decodes a GIF once and composites every frame into toolbar-icon-sized
 * ImageData. Only the sizes Chrome actually draws in the toolbar (16 and
 * 32 px for 1x/2x screens) are kept, so each setIcon call sends ~5 KB
 * instead of 64 KB.
 */

const ICON_SIZES = [16, 32];
const DEFAULT_DELAY_MS = 100; // browsers treat 0–10 ms GIF delays as 100 ms

function interlaceMap(h) {
  const m = new Array(h);
  let r = 0;
  for (let y = 0; y < h; y += 8) m[r++] = y;
  for (let y = 4; y < h; y += 8) m[r++] = y;
  for (let y = 2; y < h; y += 4) m[r++] = y;
  for (let y = 1; y < h; y += 2) m[r++] = y;
  return m;
}

/** Draw one frame's indexed pixels into the RGBA composite buffer */
function drawFrame(buffer, gifWidth, gifHeight, frame) {
  const rowMap = frame.interlaced ? interlaceMap(frame.h) : null;
  const { x, y, w, h, indices, transIdx, ct } = frame;
  if (!ct) return;

  for (let sy = 0; sy < h; sy++) {
    const dy = y + (rowMap ? rowMap[sy] : sy);
    if (dy >= gifHeight) continue;
    const rowOff = sy * w;
    for (let sx = 0; sx < w; sx++) {
      const dx = x + sx;
      if (dx >= gifWidth) break;
      const idx = indices[rowOff + sx];
      if (idx === transIdx) continue;
      const ci = idx * 3;
      const off = (dy * gifWidth + dx) * 4;
      buffer[off] = ct[ci];
      buffer[off + 1] = ct[ci + 1];
      buffer[off + 2] = ct[ci + 2];
      buffer[off + 3] = 255;
    }
  }
}

/** Clear a frame's rectangle to transparent (disposal method 2) */
function clearRect(buffer, gifWidth, gifHeight, { x, y, w, h }) {
  const xEnd = Math.min(x + w, gifWidth);
  const yEnd = Math.min(y + h, gifHeight);
  for (let row = y; row < yEnd; row++) {
    buffer.fill(0, (row * gifWidth + x) * 4, (row * gifWidth + xEnd) * 4);
  }
}

/**
 * Load a GIF and return its frames as
 * [{ imageData: { 16: ImageData, 32: ImageData }, delay: ms }]
 */
export async function loadIconFrames(url) {
  const response = await fetch(url);
  const gif = decodeGif(await response.arrayBuffer());
  const { width, height } = gif;

  // The composite lives in a plain JS buffer — no per-frame canvas readback
  const buffer = new Uint8ClampedArray(width * height * 4);
  const comp = new OffscreenCanvas(width, height);
  const compCtx = comp.getContext("2d");

  const scalers = ICON_SIZES.map((size) => {
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    return { size, ctx };
  });

  const frames = [];
  for (const frame of gif.frames) {
    const saved = frame.disposal === 3 ? buffer.slice() : null;

    drawFrame(buffer, width, height, frame);
    compCtx.putImageData(new ImageData(buffer, width, height), 0, 0);

    const imageData = {};
    for (const { size, ctx } of scalers) {
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(comp, 0, 0, size, size);
      imageData[size] = ctx.getImageData(0, 0, size, size);
    }

    const delayMs = frame.delay * 10;
    frames.push({ imageData, delay: delayMs > 10 ? delayMs : DEFAULT_DELAY_MS });

    if (frame.disposal === 2) clearRect(buffer, width, height, frame);
    else if (saved) buffer.set(saved);
  }

  return frames;
}
