import { onAccentChange } from "./accent";
import { FRAME_MS } from "./motion";
import { BAYER, readColor } from "./wordmark";

const TOGGLE_MS = 900;
// How far the moon rests from the sun, clear of its glow
const MOON_REST = 2.7;
const MOON_ANGLE = -Math.PI / 6;
const FLARE_ANGLE = -Math.PI / 4;
const HORIZON = 0.8;

const NONE = 0;
const INK = 1;
const HOT = 2;
const FAINT = 3;

type Point = {
  // Distance from the center, in sun radii
  x: number;
  y: number;
  // Size of one cell in the same unit
  cell: number;
  threshold: number;
};

// Phase counts half cycles: even is the sun, odd is the eclipse
type Draw = (point: Point, phase: number, seconds: number) => number;
type Scene = {
  draw: Draw;
  // The sun's radius as a fraction of the canvas height
  radius?: number;
  // Loaders only: the phase at a point in time, and the still for reduced motion
  phase?: (seconds: number) => number;
  still?: number;
};

export const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => t * t * (3 - 2 * t);
const night = (phase: number) => 1 - Math.abs((phase % 2) - 1);
const dither = (density: number, threshold: number, color = INK) =>
  density > threshold ? color : NONE;

export function sunlight(distance: number) {
  return distance < 1
    ? 1.5 - distance * 0.75
    : Math.max(0, 0.35 - (distance - 1) * 0.6);
}

export function corona(distance: number, angle: number, reach = 0.55) {
  if (distance < 1.15) return 1;
  const flares = reach + 0.08 * Math.cos(angle * 4);
  return clamp(0.9 * (1 - (distance - 1.1) / flares));
}

function isFlare(distance: number, angle: number, center = FLARE_ANGLE) {
  return distance < 1.2 && Math.cos(angle - center) > 0.55;
}

function flare(
  distance: number,
  angle: number,
  center = FLARE_ANGLE,
  strength = 1,
) {
  const radial = clamp(1 - (distance - 1) / 0.18);
  const angular = clamp((Math.cos(angle - center) - 0.65) / 0.35);
  return radial * angular * strength;
}

function moon(x: number, y: number, threshold: number) {
  const r2 = x * x + y * y;
  if (r2 >= 1) return NONE;
  const z = Math.sqrt(1 - r2);
  // Sunlight from below the horizon (lower-right, slightly behind the moon):
  // a crescent leans toward the sunken sun with its horns pointing up
  const lit = x * 0.84 + y * 0.48 - z * 0.26;
  // Subtle lunar maria across the disc
  const maria =
    0.88 +
    0.12 * Math.sin(x * 3.8 + y * 2.1 + 0.6) * Math.cos(x * 2.4 - y * 3.5);
  if (lit > 0) {
    const shade = clamp(0.18 + (lit / 0.55) ** 0.75) * maria;
    if (shade > threshold) return HOT;
  }
  // Faint earthshine on the unlit lunar disc, softening toward the limb
  return dither((0.18 + 0.1 * z) * maria, threshold, FAINT);
}

// The moon crosses the sun, and carries on out the other side
const transit: Draw = ({ x, y, threshold }, phase) => {
  const away = (1 - (phase % 2)) * MOON_REST;
  const moonX = Math.cos(MOON_ANGLE) * away;
  const moonY = Math.sin(MOON_ANGLE) * away;
  if (Math.hypot(x - moonX, y - moonY) < 1) return NONE;

  const distance = Math.hypot(x, y);
  const angle = Math.atan2(y, x);
  const totality = clamp(1 - Math.abs(away) / 0.6);
  const glow = ease(clamp((totality - 0.3) / 0.7)) * 0.75;
  if (flare(distance, angle, FLARE_ANGLE, glow) > threshold) return HOT;
  return dither(
    mix(sunlight(distance), corona(distance, angle), totality),
    threshold,
  );
};

// The sun sets, and the moon rises
const tide: Draw = ({ x, y, cell, threshold }, phase, seconds) => {
  const depth = y - HORIZON;
  if (Math.abs(depth) <= cell / 2) return FAINT;

  const dark = night(phase);
  const sunk = ease(1 - Math.abs(dark * 2 - 1));
  const center = mix(-0.4, HORIZON + 1.7, sunk);
  const body = (bx: number, by: number, limit: number) =>
    dark < 0.5
      ? dither(sunlight(Math.hypot(bx, by)), limit)
      : moon(bx, by, limit);

  if (depth < 0) return body(x, y - center, threshold);
  if (threshold > 0.6 - depth * 0.35) return NONE;
  const shift = Math.sin(depth * 9 - seconds * 3) * (0.06 + depth * 0.12);
  return body(x + shift, HORIZON - depth * 1.7 - center, threshold);
};

// A switch: the sun is the knob, and the moon waits at the far end
const slider: Draw = ({ x, y, cell, threshold }, phase) => {
  const end = 1.5;
  const edge = Math.hypot(Math.max(0, Math.abs(x) - end), y);
  if (edge > 1.6) return NONE;
  if (edge > 1.6 - cell) return FAINT;

  const dark = night(phase);
  const sunX = mix(-end, end, dark);
  const distance = Math.hypot(x - sunX, y);
  const angle = Math.atan2(y, x - sunX);
  const totality = clamp(1 - (end - sunX) / 0.6);
  if (Math.hypot(x - end, y) < 1) {
    return dither(0.25 * (1 - totality), threshold, FAINT);
  }
  if (totality > 0.4 && isFlare(distance, angle)) return HOT;
  return dither(
    mix(sunlight(distance), corona(distance, angle), totality),
    threshold,
  );
};

// The sun burns out from the middle until only its corona is left
const burnout: Draw = ({ x, y, threshold }, phase) => {
  const distance = Math.hypot(x, y);
  const angle = Math.atan2(y, x);
  const dark = night(phase);
  if (distance < 1) {
    const left = clamp((distance - (dark * 1.35 - 0.35)) / 0.35);
    const rim = left < 1 && left > 0.6 && dark < 0.95;
    return dither(sunlight(distance) * left, threshold, rim ? HOT : INK);
  }
  if (dark > 0.8 && isFlare(distance, angle)) return HOT;
  return dither(
    mix(sunlight(distance), corona(distance, angle), dark),
    threshold,
  );
};

// The bright edge runs around the moon with the corona trailing behind it
const orbit: Draw = ({ x, y, cell, threshold }, _phase, seconds) => {
  const distance = Math.hypot(x, y);
  if (distance < 1) return NONE;
  const angle = Math.atan2(y, x);
  const turn = (seconds * 0.55 - angle / (Math.PI * 2) + 10) % 1;

  // Smooth leading edge and long trailing decay (no hard seam at turn = 0)
  const trail = turn > 0.9 ? ease((turn - 0.9) / 0.1) : (1 - turn / 0.9) ** 1.6;

  // Soft, dithered bright highlight along the lunar limb
  const headRadial = clamp(1 - (distance - 1) / (0.18 + cell * 0.8));
  const headAngular =
    turn > 0.92 ? ease((turn - 0.92) / 0.08) : ease(clamp(1 - turn / 0.18));
  if (headRadial * headAngular * 0.85 > threshold) return HOT;

  // Ambient inner corona that swells as the bright edge sweeps past
  const reach = 0.25 + 0.38 * trail;
  return dither(
    corona(distance, angle, reach) * (0.14 + 0.86 * trail),
    threshold,
  );
};

// Totality, with the corona licking outwards
const flicker: Draw = ({ x, y, cell, threshold }, _phase, seconds) => {
  const distance = Math.hypot(x, y);
  if (distance < 1) return NONE;
  const angle = Math.atan2(y, x);
  const reach =
    0.38 +
    0.16 * Math.sin(angle * 3 + seconds * 2.8) +
    0.12 * Math.sin(angle * 5 - seconds * 4) +
    0.08 * Math.sin(seconds * 3.4);
  // Small sizes have few dots to spare, so the ring and flares get more solid
  const ring = 1 + Math.max(0.12, cell * 1.2);
  if (distance < ring) return reach > 0.5 ? HOT : INK;
  const solid = 1 + cell * 4;
  return dither(
    solid * (1 - (distance - 1.05) / Math.max(0.08, reach * 1.2)),
    threshold,
  );
};

// Five small suns progressing through the phases of a solar eclipse
const phases: Draw = ({ x, y, threshold }, _phase, seconds) => {
  const spacing = 2.9;
  const index = Math.max(-2, Math.min(2, Math.round(x / spacing)));
  const localX = x - index * spacing;
  const distance = Math.hypot(localX, y);
  if (distance > 1.48) return NONE;

  const cycle = (((seconds * 0.45 - index * 0.14) % 1) + 1) % 1;
  // Constant-velocity transit across the sun, with a brief pause as full sun
  const away = (1 - clamp(cycle / 0.78) * 2) * MOON_REST;
  const moonX = Math.cos(MOON_ANGLE) * away;
  const moonY = Math.sin(MOON_ANGLE) * away;
  const moonDist = Math.hypot(localX - moonX, y - moonY);
  if (moonDist < 1) return NONE;

  const angle = Math.atan2(y, localX);
  const totality = clamp(1 - Math.abs(away) / 0.55);

  // Diamond ring at 2nd and 3rd contact, on the limb opposite the moon's offset
  const contact = Math.abs(away);
  const ring = ease(clamp(1 - Math.abs(contact - 0.25) / 0.25)) * 0.75;
  const ringAngle = MOON_ANGLE + (away > 0 ? Math.PI : 0);
  if (flare(distance, angle, ringAngle, ring) > threshold) return HOT;

  return dither(
    mix(sunlight(distance), corona(distance, angle, 0.35), totality),
    threshold,
  );
};

// Rests on every sun and every eclipse before moving on
const pausing = (rate: number) => (seconds: number) => {
  const beat = seconds * rate;
  return Math.floor(beat) + ease(clamp((beat % 1) / 0.75));
};

const scenes = {
  transit: { draw: transit },
  tide: { draw: tide, radius: 0.25 },
  slider: { draw: slider },
  burnout: { draw: burnout },
  orbit: { draw: orbit, phase: () => 1, still: 0.2 },
  flicker: { draw: flicker, phase: () => 1, still: 0.4, radius: 0.28 },
  cycle: { draw: transit, phase: pausing(0.8), still: 1.25 },
  phases: { draw: phases, phase: () => 1, still: 0.85, radius: 0.33 },
} satisfies Record<string, Scene>;

export type SceneName = keyof typeof scenes;

function createRenderer(canvas: HTMLCanvasElement, scene: Scene) {
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const image = ctx.createImageData(width, height);
  const colors = ["--ns-accent", "--ns-fg-bright", "--ns-fg-faint"].map(
    readColor,
  );
  onAccentChange(() => {
    colors[0] = readColor("--ns-accent");
  });
  const cell = 1 / (height * (scene.radius ?? 0.3));

  return (phase: number, seconds: number) => {
    image.data.fill(0);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const point = {
          x: (x + 0.5 - width / 2) * cell,
          y: (y + 0.5 - height / 2) * cell,
          cell,
          threshold: BAYER[(y % 8) * 8 + (x % 8)],
        };
        const color = scene.draw(point, phase, seconds);
        if (color) {
          image.data.set([...colors[color - 1], 255], (y * width + x) * 4);
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  };
}

const getScene = (element: HTMLElement): Scene =>
  scenes[element.dataset.scene as SceneName];

// Every switch inside the root shares one state, so its sizes stay in sync
export function mountToggle(root: HTMLElement) {
  const scene = getScene(root);
  const buttons = [...root.querySelectorAll("button")];
  const renderers = [...root.querySelectorAll("canvas")].map((canvas) =>
    createRenderer(canvas, scene),
  );
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let phase = 0;
  let from = 0;
  let target = 0;
  let start = 0;
  let frame = 0;
  let last = 0;

  const draw = (now: number) =>
    renderers.forEach((render) => render(phase, now / 1000));

  function tick(now: number) {
    const progress = reducedMotion.matches
      ? 1
      : clamp((now - start) / TOGGLE_MS);
    if (progress < 1) {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS - 2) return;
    }
    last = now;
    phase = mix(from, target, ease(progress));
    draw(now);
  }

  function toggle() {
    from = phase;
    target += 1;
    start = performance.now();
    for (const button of buttons) {
      button.setAttribute("aria-checked", String(target % 2 === 1));
    }
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  for (const button of buttons) button.addEventListener("click", toggle);
  onAccentChange(() => draw(performance.now()));
  draw(0);
}

export function mountLoader(root: HTMLElement) {
  const scene = getScene(root);
  const renderers = [...root.querySelectorAll("canvas")].map((canvas) =>
    createRenderer(canvas, scene),
  );
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let frame = 0;
  let last = 0;

  const draw = (seconds: number) =>
    renderers.forEach((render) => render(scene.phase?.(seconds) ?? 1, seconds));

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME_MS - 2) return;
    last = now;
    draw(now / 1000);
  }

  function update() {
    cancelAnimationFrame(frame);
    if (reducedMotion.matches) draw(scene.still ?? 0);
    else if (visible) frame = requestAnimationFrame(tick);
  }

  reducedMotion.addEventListener("change", update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(root);
}
