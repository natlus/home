import { onAccentChange } from "./accent";
import { BAYER, distanceField, readColor } from "./wordmark";

const CELL = 2;
// Matches --bleed in Exposure.astro, in cells
const BLEED = 10;
const FRAME_MS = 1000 / 30;
const FONT = '"Geist Mono Variable"';
// The halo's density at the subject's edge, and how bright its dots are
const HALO = 0.55;
const HALO_ALPHA = 0.28;
// Where the light rests, as a fraction of the subject, and how far it drifts
const LIGHT = { x: 0.3, y: 0.3 };
const DRIFT = 0.08;
// The share of dots left where the subject is darkest, so text stays readable
const DARKEST = 0.4;
const SCAN_SECONDS = 0.65;
const PING_SECONDS = 1.6;
const PING_SPEED = 36;
const MAX_PINGS = 10;
const CURSOR_INTERVAL_MS = 140;

type Ping = { x: number; y: number; start: number };

export async function mountExposure(root: HTMLElement) {
  const canvas = root.querySelector("canvas")!;
  const subject = root.querySelector<HTMLElement>("[data-exposure-subject]")!;
  const ctx = canvas.getContext("2d")!;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const { text, path } = root.dataset;

  if (text) {
    await document.fonts.load(`900 100px ${FONT}`, text).catch(() => {});
  }

  const box = subject.getBoundingClientRect();
  const innerWidth = Math.ceil(box.width / CELL);
  const innerHeight = Math.ceil(box.height / CELL);
  const width = innerWidth + BLEED * 2;
  const height = innerHeight + BLEED * 2;
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${width * CELL}px`;
  canvas.style.height = `${height * CELL}px`;

  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const m = mask.getContext("2d")!;
  m.translate(BLEED, BLEED);
  m.scale(1 / CELL, 1 / CELL);
  if (text) {
    m.font = `900 ${getComputedStyle(subject).fontSize} ${FONT}`;
    m.fillText(text, 0, box.height);
  } else if (path) {
    m.fill(new Path2D(path));
  }
  const pixels = m.getImageData(0, 0, width, height).data;
  const solid = new Uint8Array(width * height);
  for (let i = 0; i < solid.length; i++) {
    solid[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
  }
  const halo = distanceField(solid, width, height).map((d) =>
    d === 0 ? 0 : Math.max(0, 1 - d / BLEED) ** 1.5,
  );

  const image = ctx.createImageData(width, height);
  let ink = readColor("--ns-accent");
  let bright = readColor("--ns-accent-bright");
  let pings: Ping[] = [];
  // When the subject first came into view
  let start: number | undefined;
  let visible = false;
  let frame = 0;
  let last = 0;

  function put(i: number, color: number[], alpha = 1) {
    image.data[i] = color[0];
    image.data[i + 1] = color[1];
    image.data[i + 2] = color[2];
    image.data[i + 3] = alpha * 255;
  }

  function draw(seconds: number) {
    image.data.fill(0);
    const still = reducedMotion.matches;
    const scan = still
      ? 1
      : Math.min(1, (seconds - (start ?? seconds)) / SCAN_SECONDS);
    const scanY = Math.round(height * scan);
    const sweepY = still
      ? -Infinity
      : ((seconds * 0.22) % 1) * (height + 40) - 20;
    const breathe = still ? 1 : 0.92 + Math.sin(seconds * 1.4) * 0.08;
    const lightX = LIGHT.x + (still ? 0 : Math.sin(seconds * 0.7) * DRIFT);
    const lightY = LIGHT.y + (still ? 0 : Math.cos(seconds * 0.45) * DRIFT);

    for (let y = 0; y < height && y <= scanY; y++) {
      const scanning = scan < 1 && scanY - y <= 1;
      const sweep = Math.exp(-((y - sweepY) ** 2) / 36) * 0.16;

      for (let x = 0; x < width; x++) {
        const cell = y * width + x;
        if (!solid[cell] && !halo[cell]) continue;

        let flare = 0;
        for (const ping of pings) {
          const age = seconds - ping.start;
          const away = Math.hypot(x - ping.x, y - ping.y) - age * PING_SPEED;
          flare += Math.exp(-(away ** 2) / 14 - age * 2.2) * 0.55;
        }

        const threshold = BAYER[(y % 8) * 8 + (x % 8)];
        if (solid[cell]) {
          const away = Math.hypot(
            ((x - BLEED) / innerWidth - lightX) * 0.8,
            (y - BLEED) / innerHeight - lightY,
          );
          const density = Math.max(DARKEST, 1.5 - away * 1.6) + sweep + flare;
          if (scanning) put(cell * 4, bright);
          else if (density > threshold) {
            put(cell * 4, flare > 0.28 ? bright : ink);
          }
        } else if (halo[cell] * (HALO * breathe + flare) > threshold) {
          put(cell * 4, ink, HALO_ALPHA + Math.min(0.45, flare * 0.5));
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME_MS - 2) return;
    last = now;
    const seconds = now / 1000;
    start ??= seconds;
    pings = pings.filter((ping) => seconds - ping.start < PING_SECONDS);
    draw(seconds);
  }

  function update() {
    cancelAnimationFrame(frame);
    if (reducedMotion.matches) {
      pings = [];
      draw(0);
    } else if (visible) frame = requestAnimationFrame(tick);
  }

  let lastPing = 0;
  root.addEventListener("pointermove", (event) => {
    if (reducedMotion.matches) return;
    if (event.timeStamp - lastPing < CURSOR_INTERVAL_MS) return;
    lastPing = event.timeStamp;
    const rect = canvas.getBoundingClientRect();
    pings = [
      ...pings.slice(1 - MAX_PINGS),
      {
        x: ((event.clientX - rect.left) / rect.width) * width,
        y: ((event.clientY - rect.top) / rect.height) * height,
        start: performance.now() / 1000,
      },
    ];
  });

  onAccentChange(() => {
    ink = readColor("--ns-accent");
    bright = readColor("--ns-accent-bright");
    draw(performance.now() / 1000);
  });
  reducedMotion.addEventListener("change", update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(canvas);
}
