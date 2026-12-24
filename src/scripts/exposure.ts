import { onAccentChange } from "./accent";
import { BAYER, distanceField, readColor } from "./wordmark";

const CELL = 2;
// Matches --bleed in Exposure.astro, in cells
const BLEED = 8;
const FRAME_MS = 1000 / 15;
const FONT = '"Geist Mono Variable"';
// The halo's density at the subject's edge, and how bright its dots are
const HALO = 0.5;
const HALO_ALPHA = 0.3;
// The share of dots missing where the subject is darkest
const SHADE = 0.55;
// Where the light comes from: upper left, swaying around it
const LIGHT_ANGLE = Math.PI * 0.27;
const SWAY = 0.3;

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
  const distance = distanceField(solid, width, height);

  const image = ctx.createImageData(width, height);
  let ink = readColor("--ns-accent");
  let visible = false;
  let frame = 0;
  let last = 0;

  function draw(seconds: number) {
    image.data.fill(0);
    const angle = LIGHT_ANGLE + Math.sin(seconds * 0.7) * SWAY;
    const lightX = Math.cos(angle);
    const lightY = Math.sin(angle);
    const drift = Math.sin(seconds * 0.45) * 0.08;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const threshold = BAYER[(y % 8) * 8 + (x % 8)];
        let alpha = 0;

        if (solid[i]) {
          // -1 on the lit side, 1 on the far side
          const across =
            ((x - BLEED) / innerWidth - 0.5) * 2 * lightX +
            ((y - BLEED) / innerHeight - 0.5) * 2 * lightY;
          const shade = Math.min(1, Math.max(0, across + drift)) * SHADE;
          // Inverted, so the holes line up with the gaps in the halo
          if (shade <= 1 - threshold) alpha = 1;
        } else {
          const reach =
            BLEED * (0.9 + 0.1 * Math.sin(seconds * 1.1 + x * 0.12 - y * 0.09));
          const halo = HALO * Math.max(0, 1 - distance[i] / reach);
          if (halo > threshold) alpha = HALO_ALPHA;
        }

        if (!alpha) continue;
        image.data.set([...ink, alpha * 255], i * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME_MS - 2) return;
    last = now;
    draw(now / 1000);
  }

  function update() {
    cancelAnimationFrame(frame);
    if (reducedMotion.matches) draw(0);
    else if (visible) frame = requestAnimationFrame(tick);
  }

  onAccentChange(() => {
    ink = readColor("--ns-accent");
    draw(reducedMotion.matches ? 0 : performance.now() / 1000);
  });
  reducedMotion.addEventListener("change", update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(canvas);
}
