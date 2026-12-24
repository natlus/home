import { clamp, ease, mix } from "./eclipse";
import { onAccentChange } from "./accent";
import { BAYER, readColor } from "./wordmark";

const CELL = 2;
const FRAME_MS = 1000 / 30;
const FONT = '"Geist Mono Variable"';

const NONE = 0;
const INK = 1;
const HOT = 2;
const FAINT = 3;
const LINE = 4;

// Fast deterministic 2D hash for static and organic noise
function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Smooth 2D value noise, 0..1
function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = ease(x - ix);
  const fy = ease(y - iy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return mix(mix(a, b, fx), mix(c, d, fx), fy);
}

// Two-octave fractal noise, 0..1
function fbm(x: number, y: number) {
  return noise(x, y) * 0.65 + noise(x * 2.13 + 7.1, y * 2.13 - 3.7) * 0.35;
}

type State = {
  width: number;
  height: number;
  letters: Uint8Array;
  dist: Float32Array;
  pointer: { x: number; y: number; active: boolean };
};

type Effect = {
  still: number;
  draw: (
    state: State,
    seconds: number,
    put: (x: number, y: number, color: number, alpha?: number) => void,
  ) => void;
};

// A dark disc drifts across the letters; only the eaten edge still burns
const umbra: Effect = {
  still: 2.2,
  draw(state, seconds, put) {
    const { width, height, letters, dist, pointer } = state;
    const radius = height * 0.42;
    const cx = pointer.active
      ? pointer.x
      : width * (0.5 + 0.34 * Math.sin(seconds * 0.55));
    const cy = pointer.active
      ? pointer.y
      : height * (0.5 + 0.14 * Math.cos(seconds * 0.38));

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const threshold = BAYER[(y % 8) * 8 + (x % 8)];
        const d = Math.hypot(x - cx, y - cy) / radius;
        const letter = letters[i] === 1;
        const edgeDist = dist[i];

        if (d < 1) {
          // Swallowed by the umbra: only a razor-thin bright corona on the eaten rim
          const rim = clamp(1 - (1 - d) / 0.14);
          if (letter && rim > 0.35 && rim > threshold) {
            put(x, y, HOT);
          } else if (!letter && edgeDist <= 2 && rim > 0.5 && rim * 0.7 > threshold) {
            put(x, y, INK, 0.7);
          }
          continue;
        }

        // Outside the umbra: corona flares out from the disc's limb
        const halo = clamp(1 - (d - 1) / 0.45);
        const angle = Math.atan2(y - cy, x - cx);
        const lick = 0.08 * Math.sin(angle * 5 + seconds * 2.1);

        if (letter) {
          if (d < 1.12 && halo + lick > threshold) {
            put(x, y, HOT);
          } else {
            // Letters dim slightly when far from the disc's harsh edge
            const density = mix(0.72, 1, halo);
            if (density > threshold) put(x, y, INK);
          }
        } else {
          // Faint aura around the letters, intensified near the eclipse limb
          const glow =
            clamp(1 - edgeDist / 7) * 0.22 +
            clamp(halo + lick) * (edgeDist < 6 ? 0.38 : 0.08);
          if (glow > threshold) put(x, y, halo > 0.65 ? INK : FAINT, 0.65);
        }
      }
    }
  },
};

// Half-submerged, dragged sideways by a slow current underneath
const undertow: Effect = {
  still: 1.8,
  draw(state, seconds, put) {
    const { width, height, letters, dist, pointer } = state;
    const baseLine = height * 0.54;
    const waterY = Math.round(
      baseLine +
        Math.sin(seconds * 0.9) * (height * 0.08) +
        (pointer.active ? (pointer.y - height * 0.5) * 0.25 : 0),
    );

    for (let y = 0; y < height; y++) {
      const depth = y - waterY;

      for (let x = 0; x < width; x++) {
        const threshold = BAYER[(y % 8) * 8 + (x % 8)];

        if (depth === 0) {
          // Thin broken waterline
          const wave = 0.45 + 0.35 * Math.sin(x * 0.18 - seconds * 2.2);
          if (wave > threshold) put(x, y, LINE);
          continue;
        }

        if (depth < 0) {
          const i = y * width + x;
          if (letters[i]) {
            put(x, y, INK);
          } else if (dist[i] < 5) {
            const aura = (1 - dist[i] / 5) * 0.18;
            if (aura > threshold) put(x, y, INK, 0.45);
          }
          continue;
        }

        // Submerged: letters sink, stretch, and shear in the dark current
        const progress = depth / Math.max(1, height - waterY);
        const pull = pointer.active
          ? Math.exp(-Math.abs(x - pointer.x) / 26) *
            Math.sin(depth * 0.5 - seconds * 6) *
            4.5
          : 0;
        const shift =
          Math.sin(depth * 0.42 - seconds * 1.9) * (1.2 + depth * 0.14) +
          Math.sin(depth * 0.19 + seconds * 1.1) * depth * 0.09 +
          pull;

        const sx = Math.round(x + shift);
        const sy = Math.round(waterY + depth * 0.85);
        const inBounds = sx >= 0 && sx < width && sy >= 0 && sy < height;
        const submerged = inBounds && letters[sy * width + sx] === 1;

        // Also pull a faint inverted reflection of the dry letters downward
        const ry = Math.round(waterY - depth * 1.15);
        const reflected =
          sx >= 0 && sx < width && ry >= 0 && ry < height && letters[ry * width + sx] === 1;

        const fade = clamp(1 - progress * 0.92);
        if (submerged) {
          const density = fade * (depth % 3 === 0 ? 0.35 : 0.85);
          if (density > threshold) {
            put(x, y, progress < 0.35 ? INK : FAINT);
          }
        } else if (reflected) {
          const density = fade * 0.35;
          if (density > threshold) put(x, y, FAINT);
        }
      }
    }
  },
};

// Eaten from the edges by a slow burn, then reforms out of the ash
const cinder: Effect = {
  still: 3.1,
  draw(state, seconds, put) {
    const { width, height, letters, dist, pointer } = state;
    // Slow breathing burn cycle: 0 = intact, 1 = mostly consumed
    const cycle = 0.5 - 0.5 * Math.cos(seconds * 0.55);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const threshold = BAYER[(y % 8) * 8 + (x % 8)];
        const n = fbm(x * 0.075, y * 0.075 + seconds * 0.35);

        // Pointer fans the burn locally
        const heat = pointer.active
          ? Math.exp(-Math.hypot(x - pointer.x, y - pointer.y) / 22) * 0.45
          : 0;

        const burn = cycle * 0.85 + heat;

        if (letters[i]) {
          // Letters erode where noise falls below the burn threshold
          const delta = n - burn;
          if (delta > 0.1) {
            put(x, y, INK);
          } else if (delta > 0.01) {
            // White-hot ember front
            put(x, y, HOT);
          } else if (delta > -0.1) {
            // Dying coals
            const ember = clamp((delta + 0.1) / 0.11);
            if (ember > threshold) put(x, y, INK);
          }
        } else {
          // Drifting ash and sparks rising from the letters
          const belowY = Math.min(height - 1, y + Math.round(4 + (seconds * 8) % 6));
          const nearLetter = dist[i] < 10 || dist[belowY * width + x] < 6;
          if (!nearLetter) continue;

          const rise = fbm(x * 0.11, y * 0.11 + seconds * 1.4);
          const ash = clamp((rise - 0.58) * 2.4) * (0.35 + cycle * 0.65);
          if (ash > threshold) {
            put(x, y, rise > 0.78 ? HOT : FAINT, rise > 0.78 ? 0.9 : 0.65);
          }
        }
      }
    }
  },
};

// A dead channel that almost resolves; scanlines tear it apart
const signal: Effect = {
  still: 1.4,
  draw(state, seconds, put) {
    const { width, height, letters, pointer } = state;
    const step = Math.floor(seconds * 12);
    // Signal strength swells and drops, with sudden dropouts
    const surge = 0.5 + 0.5 * Math.sin(seconds * 0.85);
    const dropout = hash(step, 19.3) > 0.86 ? 0.25 : 1;
    const interference = pointer.active ? 0.35 : 0;
    const clarity = clamp(surge * dropout - interference);

    // Precompute per-row horizontal tear offsets
    const rowShift = new Int16Array(height);
    for (let y = 0; y < height; y++) {
      const band = Math.floor(y / 3);
      const r = hash(band, step * 1.7);
      if (r > 0.82 - interference * 0.3) {
        rowShift[y] = Math.round((hash(band + 41, step) - 0.5) * 18);
      }
    }

    for (let y = 0; y < height; y++) {
      const shift = rowShift[y];
      const scanline = y % 2 === 0 ? 1 : 0.68;

      for (let x = 0; x < width; x++) {
        const threshold = BAYER[(y % 8) * 8 + (x % 8)];
        const sx = x + shift;
        const letter =
          sx >= 0 && sx < width && letters[y * width + sx] === 1;
        const grain = hash(x + step * 13, y + step * 7);

        if (letter) {
          if (Math.abs(shift) > 4 && grain > 0.55) {
            put(x, y, HOT);
          } else {
            const density = mix(0.28, 0.98, clarity) * scanline;
            if (density > threshold) {
              put(x, y, grain > 0.94 ? HOT : INK);
            }
          }
        } else {
          // Cold dead-channel static stronger when the signal fades
          const noiseLevel = mix(0.22, 0.05, clarity) + (Math.abs(shift) > 0 ? 0.08 : 0);
          if (grain < noiseLevel && noiseLevel * 3.5 > threshold) {
            put(x, y, FAINT, 0.75);
          }
        }
      }
    }
  },
};

const effects = {
  umbra,
  undertow,
  cinder,
  signal,
} satisfies Record<string, Effect>;

export type TextEffectName = keyof typeof effects;

export async function mountTextEffect(root: HTMLElement) {
  const name = root.dataset.textEffect as TextEffectName;
  const word = (root.dataset.word || name).toUpperCase();
  const effect = effects[name];
  const canvas = root.querySelector("canvas");
  if (!effect || !canvas) return;

  const ctx = canvas.getContext("2d")!;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  await document.fonts.load(`900 64px ${FONT}`, word).catch(() => {});

  const colors = [
    "--ns-accent",
    "--ns-fg-bright",
    "--ns-fg-faint",
    "--waterline",
  ].map(readColor);
  onAccentChange(() => {
    colors[0] = readColor("--ns-accent");
    if (state.width && state.height && reducedMotion.matches) {
      draw(effect.still);
    }
  });

  const state: State = {
    width: 0,
    height: 0,
    letters: new Uint8Array(),
    dist: new Float32Array(),
    pointer: { x: 0, y: 0, active: false },
  };

  let image: ImageData;
  let visible = false;
  let frame = 0;
  let last = 0;

  function layout() {
    const width = Math.round(canvas!.clientWidth / CELL);
    const height = Math.round(canvas!.clientHeight / CELL);
    if (!width || !height) return false;

    state.width = width;
    state.height = height;
    canvas!.width = width;
    canvas!.height = height;
    image = ctx.createImageData(width, height);

    const mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    const m = mask.getContext("2d")!;

    m.font = `900 64px ${FONT}`;
    const box = m.measureText(word);
    const textWidth = box.actualBoundingBoxLeft + box.actualBoundingBoxRight;
    const textHeight = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;

    const maxW = width * 0.82;
    const maxH = height * 0.56;
    const scale = Math.min(maxW / textWidth, maxH / textHeight);
    const size = 64 * scale;

    m.font = `900 ${size}px ${FONT}`;
    const fitted = m.measureText(word);
    const fittedW = fitted.actualBoundingBoxLeft + fitted.actualBoundingBoxRight;
    const x = (width - fittedW) / 2 + fitted.actualBoundingBoxLeft;
    const y = (height + fitted.actualBoundingBoxAscent) / 2;
    m.fillText(word, x, y);

    const pixels = m.getImageData(0, 0, width, height).data;
    const letters = new Uint8Array(width * height);
    for (let i = 0; i < letters.length; i++) {
      letters[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
    }
    state.letters = letters;

    // Two-pass Euclidean distance transform to the nearest letter pixel
    const dist = new Float32Array(width * height).fill(Infinity);
    const spread = (px: number, py: number, step: number) => {
      const idx = py * width + px;
      if (letters[idx]) dist[idx] = 0;
      for (const [dx, dy] of [
        [-1, 0],
        [0, -1],
        [-1, -1],
        [1, -1],
      ]) {
        const nx = px + dx * step;
        const ny = py + dy * step;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        dist[idx] = Math.min(
          dist[idx],
          dist[ny * width + nx] + Math.hypot(dx, dy),
        );
      }
    };
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) spread(px, py, 1);
    }
    for (let py = height - 1; py >= 0; py--) {
      for (let px = width - 1; px >= 0; px--) spread(px, py, -1);
    }
    state.dist = dist;
    return true;
  }

  function put(x: number, y: number, color: number, alpha = 1) {
    if (color === NONE) return;
    const rgb = colors[color - 1];
    const i = (y * state.width + x) * 4;
    image.data[i] = rgb[0];
    image.data[i + 1] = rgb[1];
    image.data[i + 2] = rgb[2];
    image.data[i + 3] = Math.round(alpha * 255);
  }

  function draw(seconds: number) {
    image.data.fill(0);
    effect.draw(state, seconds, put);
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
    if (!state.width || !state.height) return;
    if (reducedMotion.matches) draw(effect.still);
    else if (visible) frame = requestAnimationFrame(tick);
  }

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = ((event.clientX - rect.left) / rect.width) * state.width;
    state.pointer.y = ((event.clientY - rect.top) / rect.height) * state.height;
    state.pointer.active = true;
  });

  canvas.addEventListener("pointerleave", () => {
    state.pointer.active = false;
  });

  reducedMotion.addEventListener("change", update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(root);
  new ResizeObserver(() => {
    if (layout()) update();
  }).observe(canvas);
}
