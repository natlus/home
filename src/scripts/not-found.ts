import { onAccentChange } from "./accent";
import { clamp, corona, ease, mix, sunlight } from "./eclipse";
import { FRAME_MS } from "./motion";
import { BAYER, readColor } from "./wordmark";

const CELL = 2;
const FONT = '"Geist Mono Variable"';
// Sizes as fractions: the digits' height of the width, the rest of that height
const CAP = 0.27;
const HORIZON = 1.5;
const SUN_RADIUS = 0.42;
const SUN_HEIGHT = 0.62;
const DIGIT_OFFSET = 1.12;
const FLARE_ANGLE = -Math.PI / 4;
const MOON_START = 1.7;
const MOON_ANGLE = -Math.PI / 6;
const ECLIPSE_SECONDS = 8;
const BREATH_SECONDS = 11;
const MEMORY_ALPHA = 0.5;

// A steady random number for each cell, 0..1
function noise(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export async function mountNotFound(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  await document.fonts.load(`900 100px ${FONT}`, "4").catch(() => {});

  let ink = readColor("--ns-accent");
  const bright = readColor("--ns-fg-bright");
  const ash = readColor("--ns-fg-faint");
  const line = readColor("--waterline");
  onAccentChange(() => {
    ink = readColor("--ns-accent");
  });

  let width = 0;
  let height = 0;
  let cap = 0;
  let horizon = 0;
  let digits = new Uint8Array();
  let image: ImageData;
  let visible = true;
  let frame = 0;
  let last = 0;
  let seconds = 0;

  function layout() {
    width = Math.round(canvas.clientWidth / CELL);
    height = Math.round(canvas.clientHeight / CELL);
    if (!width || !height) return false;

    canvas.width = width;
    canvas.height = height;
    image = ctx.createImageData(width, height);
    cap = width * CAP;
    horizon = Math.round(cap * HORIZON);

    const mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    const m = mask.getContext("2d")!;
    m.font = `900 100px ${FONT}`;
    const size = (100 * cap) / m.measureText("4").actualBoundingBoxAscent;
    m.font = `900 ${size}px ${FONT}`;
    m.textAlign = "center";
    m.fillText("4", width / 2 - cap * DIGIT_OFFSET, horizon);
    m.fillText("4", width / 2 + cap * DIGIT_OFFSET, horizon);

    const pixels = m.getImageData(0, 0, width, height).data;
    digits = new Uint8Array(width * height);
    for (let i = 0; i < digits.length; i++) {
      digits[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
    }
    return true;
  }

  function put(x: number, y: number, color: number[], alpha = 1) {
    const i = (y * width + x) * 4;
    image.data[i] = color[0];
    image.data[i + 1] = color[1];
    image.data[i + 2] = color[2];
    image.data[i + 3] = alpha * 255;
  }

  function draw() {
    image.data.fill(0);

    const radius = cap * SUN_RADIUS;
    const sunY = horizon - cap * SUN_HEIGHT;
    const away = (1 - ease(clamp(seconds / ECLIPSE_SECONDS))) * MOON_START;
    const moonX = Math.cos(MOON_ANGLE) * away;
    const moonY = Math.sin(MOON_ANGLE) * away;
    const totality = ease(clamp(1 - away / 0.6));
    const breath = Math.sin((seconds / BREATH_SECONDS) * Math.PI * 2);
    const reach = 0.5 + 0.12 * breath * totality;

    const isDigit = (x: number, y: number) =>
      x >= 0 && x < width && y >= 0 && digits[y * width + x] === 1;

    function drawSky(x: number, y: number, threshold: number) {
      const dx = (x + 0.5 - width / 2) / radius;
      const dy = (y + 0.5 - sunY) / radius;
      const distance = Math.hypot(dx, dy);

      if (isDigit(x, y)) {
        // The eclipse only catches the edges that face it
        const light = mix(1, 0.75 - (distance - 1) * 0.55, totality);
        put(x, y, light > threshold ? ink : ash);
        return;
      }
      if (Math.hypot(dx - moonX, dy - moonY) < 1) return;

      const angle = Math.atan2(dy, dx);
      // A thin crescent of light, tapering off around the edge
      const flare = Math.max(0, Math.cos(angle - FLARE_ANGLE)) ** 1.5 * 0.09;
      if (distance >= 1 && distance < 1 + flare * totality) {
        put(x, y, bright);
        return;
      }
      const light = mix(
        sunlight(distance),
        corona(distance, angle, reach),
        totality,
      );
      if (light > threshold) {
        put(x, y, ink);
        return;
      }
      // Stars come out as the light goes
      if (distance < 1.8 || noise(x, y) < 0.9975) return;
      const twinkle = 0.7 + 0.3 * Math.sin(seconds * 0.8 + x);
      put(x, y, ash, totality * twinkle);
    }

    // The water still holds everything as it was, in full light
    function drawWater(x: number, y: number, threshold: number) {
      const depth = y - horizon;
      const fade = 1 - depth / (height - horizon);
      const shift =
        Math.sin(depth * 0.45 - seconds * 0.8) * (0.6 + depth * 0.05) +
        Math.sin(depth * 0.17 + seconds * 0.5) * depth * 0.05;
      const fromX = Math.round(x + shift);
      const fromY = Math.round(horizon - depth * 1.4);
      const row = depth % 3 === 0 ? 0.25 : 0.85;

      const distance =
        Math.hypot(fromX + 0.5 - width / 2, fromY + 0.5 - sunY) / radius;
      const light = isDigit(fromX, fromY) ? 1 : sunlight(distance);
      if (light * fade * row <= threshold) return;
      put(x, y, ink, mix(1, MEMORY_ALPHA - 0.12 * breath, totality));
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const threshold = BAYER[(y % 8) * 8 + (x % 8)];
        if (y < horizon) drawSky(x, y, threshold);
        else if (y === horizon) put(x, y, line);
        else drawWater(x, y, threshold);
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < FRAME_MS - 2) return;
    last = now;
    seconds += Math.min(elapsed, 100) / 1000;
    draw();
  }

  function update() {
    cancelAnimationFrame(frame);
    if (!width || !height) return;
    if (reducedMotion.matches) {
      seconds = ECLIPSE_SECONDS;
      draw();
    } else if (visible) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  reducedMotion.addEventListener("change", update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(canvas);
  new ResizeObserver(() => {
    if (layout()) update();
  }).observe(canvas);
}
