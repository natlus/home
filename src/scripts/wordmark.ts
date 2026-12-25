import { onAccentChange } from "./accent";
import { FRAME_MS } from "./motion";

const CELL = 2;
const FONT = '"Geist Mono Variable"';
// Leaves enough sky above the letters for the whole glow of the resting sun
const HORIZON = 0.76;
const REST = { x: 0.765, y: 0.35 };
// The letters' glow: how dense it is at their edges, and how bright its dots are
const GLOW = 0.5;
const GLOW_ALPHA = 0.25;
const RIPPLE_SECONDS = 2.5;
const MAX_RIPPLES = 16;
const KEY_STRENGTH = 7;
const CURSOR_STRENGTH = 5;
const CURSOR_GLINT = 0.55;
const CURSOR_INTERVAL_MS = 120;

// 8x8 ordered dither thresholds, 0..1
export const BAYER = (() => {
  let m = [[0]];
  while (m.length < 8) {
    const n = m.length;
    m = Array.from({ length: n * 2 }, (_, y) =>
      Array.from({ length: n * 2 }, (_, x) => {
        const offset = y < n ? (x < n ? 0 : 2) : x < n ? 3 : 1;
        return m[y % n][x % n] * 4 + offset;
      }),
    );
  }
  return m.flat().map((v) => (v + 0.5) / 64);
})();

// With a depth, a ripple is a ring around that point. Without, it crosses all the water.
type Ripple = { x: number; depth?: number; start: number };

export function readColor(name: string) {
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.fillStyle = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  // Opaque colors read back as #rrggbb. Some browsers add noise to getImageData.
  const hex = parseInt(ctx.fillStyle.slice(1), 16);
  return [hex >> 16, (hex >> 8) & 255, hex & 255];
}

// Each cell's distance to the nearest filled one, swept down the grid and back up
export function distanceField(
  filled: Uint8Array,
  width: number,
  height: number,
) {
  const field = new Float32Array(width * height).fill(Infinity);
  const spread = (x: number, y: number, step: number) => {
    const i = y * width + x;
    if (filled[i]) field[i] = 0;
    for (const [dx, dy] of [
      [-1, 0],
      [0, -1],
      [-1, -1],
      [1, -1],
    ]) {
      const nx = x + dx * step;
      const ny = y + dy * step;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      field[i] = Math.min(
        field[i],
        field[ny * width + nx] + Math.hypot(dx, dy),
      );
    }
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) spread(x, y, 1);
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) spread(x, y, -1);
  }
  return field;
}

export async function mountWordmark(root: HTMLElement) {
  const canvas = root.querySelector("canvas")!;
  const ctx = canvas.getContext("2d")!;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  await document.fonts.load(`900 100px ${FONT}`, "NATLUS").catch(() => {});

  let ink = readColor("--ns-accent");
  const line = readColor("--waterline");
  onAccentChange(() => {
    ink = readColor("--ns-accent");
    if (width && height) draw(performance.now());
  });

  let width = 0;
  // Room for the glow on each side of the letters
  let bleed = 0;
  let height = 0;
  let horizon = 0;
  let cap = 0;
  let letters = new Uint8Array();
  let glow = new Float32Array();
  let image: ImageData;

  // Sun position: x as a fraction of the letters' width, y in cap heights above the horizon
  const sun = { x: REST.x, y: -0.8 };
  let ripples: Ripple[] = [];
  let visible = true;
  let frame = 0;
  let last = 0;

  function layout() {
    width = Math.round(canvas.clientWidth / CELL);
    bleed = Math.round((canvas.clientWidth - root.clientWidth) / 2 / CELL);
    height = Math.round(root.clientHeight / CELL);
    if (!width || !height) return false;

    canvas.width = width;
    canvas.height = height;
    horizon = Math.round(height * HORIZON);
    image = ctx.createImageData(width, height);

    const mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    const m = mask.getContext("2d")!;
    m.font = `900 100px ${FONT}`;
    const box = m.measureText("NATLUS");
    const size =
      (100 * (width - bleed * 2)) /
      (box.actualBoundingBoxLeft + box.actualBoundingBoxRight);
    m.font = `900 ${size}px ${FONT}`;
    m.fillText(
      "NATLUS",
      bleed + (box.actualBoundingBoxLeft * size) / 100,
      horizon,
    );
    cap = m.measureText("N").actualBoundingBoxAscent;

    const pixels = m.getImageData(0, 0, width, height).data;
    letters = new Uint8Array(width * height);
    for (let i = 0; i < letters.length; i++) {
      letters[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
    }

    glow = distanceField(letters, width, height);
    glow = glow.map((d) =>
      d === 0 ? 0 : GLOW * Math.max(0, 1 - d / bleed) ** 1.5,
    );
    return true;
  }

  function sunX() {
    return bleed + sun.x * (width - bleed * 2);
  }

  // How much ink a point above the horizon holds, 0..1
  function sample(x: number, y: number) {
    const radius = cap * 0.68;
    const dx = x - sunX();
    const dy = y - (horizon - sun.y * cap);
    const distance = Math.sqrt(dx * dx + dy * dy) / radius;
    const letter =
      x >= 0 && x < width && y >= 0 && letters[y * width + x] === 1;

    if (distance < 1) {
      const density = Math.min(1, 1.5 - distance * 0.75);
      return letter ? 0 : density;
    }
    return letter ? 1 : Math.max(0, 0.3 - (distance - 1) * 0.55);
  }

  function put(i: number, color: number[], alpha = 1) {
    image.data[i] = color[0];
    image.data[i + 1] = color[1];
    image.data[i + 2] = color[2];
    image.data[i + 3] = alpha * 255;
  }

  function draw(seconds: number) {
    image.data.fill(0);

    for (let y = 0; y < height; y++) {
      const depth = y - horizon;
      const fade = 1 - depth / (height - horizon);

      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        let density: number;

        if (depth < 0) {
          density = sample(x, y);
        } else if (depth === 0) {
          if (x >= bleed && x < width - bleed) put(i, line);
          continue;
        } else {
          let shift =
            Math.sin(depth * 0.55 - seconds * 1.6) * (0.6 + depth * 0.09) +
            Math.sin(depth * 0.21 + seconds * 0.9) * depth * 0.06;
          let glint = 0;
          for (const ripple of ripples) {
            const age = seconds - ripple.start;
            if (ripple.depth !== undefined) {
              const dx = x - ripple.x;
              const away = Math.hypot(dx, (depth - ripple.depth) * 2);
              const offset = (away - age * 32) / 5;
              const ring = Math.exp(-offset * offset - age * 1.8);
              shift += Math.sign(dx) * ring * CURSOR_STRENGTH;
              glint += ring * CURSOR_GLINT;
              continue;
            }
            const away = Math.abs(x - ripple.x);
            shift +=
              Math.sin(away * 0.22 + depth * 0.4 - age * 9) *
              KEY_STRENGTH *
              Math.exp(-age * 1.6 - away / (12 + age * 60));
          }
          const reflected = sample(
            Math.round(x + shift),
            Math.max(0, Math.round(horizon - depth * 1.7)),
          );
          density =
            reflected * fade * (depth % 3 === 0 ? 0.25 : 0.8) +
            Math.min(CURSOR_GLINT, glint);
        }

        const threshold = BAYER[(y % 8) * 8 + (x % 8)];
        if (density > threshold) put(i, ink);
        else if (depth < 0 && glow[i / 4] > threshold) put(i, ink, GLOW_ALPHA);
      }
    }

    ctx.putImageData(image, 0, 0);
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < FRAME_MS - 2) return;
    last = now;

    const ease = 1 - Math.exp(-Math.min(elapsed, 100) / 350);
    sun.y += (REST.y - sun.y) * ease;

    const seconds = now / 1000;
    ripples = ripples.filter((r) => seconds - r.start < RIPPLE_SECONDS);
    draw(seconds);
  }

  function update() {
    cancelAnimationFrame(frame);
    if (!width || !height) return;
    if (reducedMotion.matches) {
      Object.assign(sun, REST);
      ripples = [];
      draw(0);
    } else if (visible) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function ripple(x: number, depth?: number) {
    if (reducedMotion.matches) return;
    ripples = [
      ...ripples.slice(1 - MAX_RIPPLES),
      { x, depth, start: performance.now() / 1000 },
    ];
  }

  let lastCursorRipple = 0;
  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    const depth = ((event.clientY - rect.top) / rect.height) * height - horizon;
    if (depth < 0) return;
    if (event.timeStamp - lastCursorRipple < CURSOR_INTERVAL_MS) return;
    lastCursorRipple = event.timeStamp;
    ripple(((event.clientX - rect.left) / rect.width) * width, depth);
  });
  window.addEventListener("keydown", (event) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key.length === 1) ripple(sunX());
  });

  reducedMotion.addEventListener("change", update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(canvas);
  new ResizeObserver(() => {
    if (layout()) update();
  }).observe(canvas);
}
