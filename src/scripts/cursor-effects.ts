import { onAccentChange } from "./accent";
import { clamp, ease, mix } from "./eclipse";
import { FRAME_MS } from "./motion";
import { hash } from "./text-effects";
import { BAYER, readColor } from "./wordmark";

const CELL = 2;

const INK = 0;
const HOT = 1;
const FAINT = 2;
const LINE = 3;

type Point = { x: number; y: number };

type State = {
  width: number;
  height: number;
  // `moved` is when the pointer last moved, in seconds
  pointer: Point & { active: boolean; moved: number };
};

type Put = (x: number, y: number, color: number, alpha?: number) => void;

type Effect = {
  // Places everything for a new canvas size, posed for reduced motion
  reset: (state: State) => void;
  step: (state: State, seconds: number, delta: number) => void;
  draw: (state: State, seconds: number, put: Put) => void;
};

// How far to move towards a target in `delta` seconds, whatever the frame rate
function approach(delta: number, seconds: number) {
  return 1 - Math.exp(-delta / seconds);
}

// Something under the water follows the cursor, and surfaces when it holds still
function lure(): Effect {
  const SEGMENTS = 16;
  const SPACING = 5;
  const RING_SECONDS = 2.5;
  const RING_INTERVAL = 0.12;
  const MAX_RINGS = 12;

  let body: Point[] = [];
  let rings: (Point & { start: number })[] = [];
  // 0 is deep down, 1 is at the surface
  let rise = 0;
  let lastMoved = 0;

  return {
    reset({ width, height }) {
      body = Array.from({ length: SEGMENTS }, (_, i) => ({
        x: width * 0.56 - i * SPACING,
        y: height * 0.5 + Math.sin(i * 0.45) * 7,
      }));
      rings = [];
      rise = 0.7;
    },

    step({ width, height, pointer }, seconds, delta) {
      const head = body[0];
      const target = {
        x: width * (0.5 + 0.38 * Math.sin(seconds * 0.23)),
        y: height * (0.5 + 0.26 * Math.sin(seconds * 0.37)),
      };
      let speed = 24;
      let surface = 0.15;

      if (pointer.active) {
        // Circles the cursor, closing in for as long as it holds still
        const held = seconds - pointer.moved;
        const orbit = 40 * Math.exp(-held / 1.4);
        target.x = pointer.x + Math.cos(seconds * 1.1) * orbit;
        target.y = pointer.y + Math.sin(seconds * 1.1) * orbit * 0.7;
        speed = 60;
        const near = Math.hypot(head.x - pointer.x, head.y - pointer.y) < 12;
        if (near && held > 1) surface = 1;

        if (pointer.moved > lastMoved + RING_INTERVAL) {
          lastMoved = pointer.moved;
          rings = [
            ...rings.slice(1 - MAX_RINGS),
            { x: pointer.x, y: pointer.y, start: seconds },
          ];
        }
      }
      rings = rings.filter((ring) => seconds - ring.start < RING_SECONDS);

      // Comes up slowly, dives fast
      rise += (surface - rise) * approach(delta, surface > rise ? 1.3 : 0.35);

      const dx = target.x - head.x;
      const dy = target.y - head.y;
      const away = Math.hypot(dx, dy);
      const stride = Math.min(away * approach(delta, 0.7), speed * delta);
      if (away > 0) {
        head.x += (dx / away) * stride;
        head.y += (dy / away) * stride;
      }
      for (let i = 1; i < body.length; i++) {
        const lead = body[i - 1];
        const gap = Math.hypot(lead.x - body[i].x, lead.y - body[i].y);
        if (gap <= SPACING) continue;
        const pull = 1 - SPACING / gap;
        body[i].x += (lead.x - body[i].x) * pull;
        body[i].y += (lead.y - body[i].y) * pull;
      }
    },

    draw({ width, height }, seconds, put) {
      const maw = mix(8, 25, ease(clamp(rise)));
      const radii = body.map((_, i) =>
        i === 0 ? maw : mix(8, 1.5, i / SEGMENTS),
      );

      for (let y = 0; y < height; y++) {
        const swell = Math.sin(y * 0.33 - seconds * 0.7);
        for (let x = 0; x < width; x++) {
          const threshold = BAYER[(y % 8) * 8 + (x % 8)];

          // Distance to the edge of the body, negative inside it
          let edge = Infinity;
          for (let i = 0; i < body.length; i++) {
            const bx = x - body[i].x;
            const by = y - body[i].y;
            const limit = edge + radii[i];
            if (limit <= 0 || bx * bx + by * by >= limit * limit) continue;
            edge = Math.hypot(bx, by) - radii[i];
          }
          if (edge < 0) {
            if (rise > 0.5 && edge > -1.2) put(x, y, INK, rise);
            continue;
          }

          let ripple = 0;
          for (const ring of rings) {
            const age = seconds - ring.start;
            const offset =
              (Math.hypot(x - ring.x, (y - ring.y) * 1.5) - age * 30) / 3;
            if (Math.abs(offset) > 3) continue;
            ripple += Math.exp(-offset * offset - age * 1.8);
          }

          const lick =
            0.8 +
            0.2 *
              Math.sin(x * 0.31 + seconds * 2.3) *
              Math.cos(y * 0.27 - seconds * 1.7);
          const corona =
            clamp(1 - edge / mix(5, 16, rise)) ** 1.5 *
            mix(0.25, 0.95, rise) *
            lick;
          const light = corona + Math.min(0.6, ripple * 0.6);
          if (light > threshold) {
            put(x, y, INK, clamp(0.35 + light * 0.8));
            continue;
          }

          const water =
            0.17 +
            0.09 * swell * Math.sin(x * 0.045 + y * 0.09 + seconds * 0.4);
          if (water > threshold) put(x, y, FAINT, 0.7);
        }
      }
    },
  };
}

// Where the figure stands each time it's closer, as fractions of the height.
// The last one is too close to fit.
const STANCES = [
  { size: 0.22, feet: 0.05 },
  { size: 0.36, feet: 0.1 },
  { size: 0.56, feet: 0.17 },
  { size: 0.86, feet: 0.3 },
  { size: 1.5, feet: 0.96 },
];

// Whether a point is in the figure. Both are fractions of its height, u from its
// middle and v up from its feet.
function inFigure(u: number, v: number, lean: number) {
  if (v < 0 || v > 1) return false;
  if (Math.hypot((u - lean) / 0.052, (v - 0.925) / 0.075) < 1) return true;
  const across = Math.abs(u);
  if (v > 0.86) return false;
  // Sloping shoulders, then a long coat with a split between the legs
  if (v > 0.74) {
    return across < 0.028 + 0.092 * Math.sqrt(1 - ((v - 0.74) / 0.12) ** 2);
  }
  if (v < 0.36 && across < 0.016 * (1 - v / 0.36) + 0.004) return false;
  return across < mix(0.066, 0.12, ease(v / 0.74));
}

// The cursor is the only light. Whatever it finds is closer once it looks away.
function vigil(): Effect {
  const HORIZON = 0.6;
  // The lamp's brightness, one step at a time at 6hz
  const FLICKER = [1, 0.94, 1, 0.86, 0.97, 0.9, 1, 0.78, 0.93];

  const light = { x: 0, y: 0 };
  let stance = 0;
  let figureX = 0;
  // Seconds it has been in the light, and in the dark since
  let seen = 0;
  let unseen = 0;

  const reach = (state: State) => Math.min(54, state.width * 0.22);

  return {
    reset({ width, height }) {
      stance = 2;
      figureX = Math.round(width * 0.6);
      light.x = figureX - 10;
      light.y = height * 0.4;
      seen = 0;
      unseen = 0;
    },

    step(state, seconds, delta) {
      const { width, height, pointer } = state;
      const target = pointer.active
        ? pointer
        : {
            x: width * (0.5 + 0.42 * Math.sin(seconds * 0.4)),
            y: height * (0.45 + 0.08 * Math.sin(seconds * 0.9)),
          };
      const follow = approach(delta, pointer.active ? 0.12 : 0.9);
      light.x += (target.x - light.x) * follow;
      light.y += (target.y - light.y) * follow;

      const radius = reach(state);
      const size = STANCES[stance].size * height;
      const feet = (HORIZON + STANCES[stance].feet) * height;
      const beside = Math.max(0, Math.abs(light.x - figureX) - size * 0.13);
      const above = Math.max(0, feet - size - light.y, light.y - feet);
      const away = Math.hypot(beside, above);

      if (away < radius * 0.6) seen += delta;
      unseen = away > radius ? unseen + delta : 0;
      if (seen < 0.3 || unseen < 0.4) return;

      seen = 0;
      unseen = 0;
      stance = (stance + 1) % STANCES.length;
      // Always arrives in the dark, on the side with more of it
      const half = STANCES[stance].size * height * 0.13;
      const side = light.x < width / 2 ? 1 : -1;
      const room = side > 0 ? width - light.x : light.x;
      const nearest = radius + half + 4;
      const farthest = Math.max(nearest, room - half);
      figureX = Math.round(
        light.x + side * mix(nearest, farthest, Math.random() * 0.7),
      );
    },

    draw(state, seconds, put) {
      const { width, height } = state;
      const radius = reach(state);
      const horizon = Math.round(height * HORIZON);
      const size = STANCES[stance].size * height;
      const feet = horizon + STANCES[stance].feet * height;
      const power = FLICKER[Math.floor(seconds * 6) % FLICKER.length];
      // It turns its head to the light
      const lean = Math.tanh((light.x - figureX) / radius) * 0.014;

      for (let y = 0; y < height; y++) {
        const depth = y - horizon;
        const shift =
          depth > 0
            ? Math.sin(depth * 0.55 - seconds * 1.6) * (0.6 + depth * 0.05)
            : 0;

        for (let x = 0; x < width; x++) {
          const u = (x - figureX) / size;
          if (inFigure(u, (feet - y) / size, lean)) continue;

          const away = Math.hypot(x - light.x, y - light.y) / radius;
          let density = clamp(1.05 - away) ** 1.3 * power;
          if (depth > 0) {
            density *= depth % 3 === 0 ? 0.3 : 0.75;
            const mirrored = (x + shift - figureX) / size;
            if (inFigure(mirrored, (y - feet) / size, lean)) density *= 0.2;
          }

          const threshold = BAYER[(y % 8) * 8 + (x % 8)];
          if (density > threshold) {
            put(
              x,
              y,
              away + threshold * 0.22 < 0.26 ? HOT : INK,
              clamp(0.4 + density),
            );
          } else if (depth === 0) {
            put(x, y, LINE);
          }
        }
      }
    },
  };
}

type Watcher = Point & {
  // Half the width of one eye
  size: number;
  // When it dares to open, 0 is first and 1 is last
  nerve: number;
  open: number;
  look: Point;
};

// Pairs of eyes in the dark. They shut near the cursor, and gather when it rests.
function gaze(): Effect {
  const COLUMN = 54;
  const ROW = 27;
  const SHY = 30;

  let watchers: Watcher[] = [];

  return {
    reset({ width, height }) {
      const columns = Math.max(1, Math.floor(width / COLUMN));
      const rows = Math.max(1, Math.floor(height / ROW));
      watchers = Array.from({ length: columns * rows }, (_, i) => {
        const column = i % columns;
        const row = Math.floor(i / columns);
        const size = Math.round(mix(3, 9, hash(i, 4) ** 1.8));
        // Every other row is offset, so they don't line up
        const offset = (row % 2 ? 0.7 : 0.3) + (hash(i, 1) - 0.5) * 0.4;
        const margin = size * 2 + 6;
        const x = Math.min(
          width - margin,
          Math.max(margin, ((column + offset) * width) / columns),
        );
        const y = ((row + 0.5 + (hash(i, 2) - 0.5) * 0.35) * height) / rows;
        const nerve = hash(i, 3);
        return {
          x: Math.round(x),
          y: Math.round(y),
          size,
          nerve,
          open: nerve < 0.6 ? 1 : 0,
          look: {
            x: Math.tanh((width / 2 - x) / 30),
            y: Math.tanh((height / 2 - y) / 30),
          },
        };
      });
    },

    step({ width, height, pointer }, seconds, delta) {
      const held = seconds - pointer.moved;
      const boldness = pointer.active ? 0.3 + held / 5 : 0.3;
      const target = pointer.active
        ? pointer
        : {
            x: width * (0.5 + 0.5 * Math.sin(seconds * 0.3)),
            y: height * 0.5,
          };

      watchers.forEach((watcher, i) => {
        const dx = target.x - watcher.x;
        const dy = target.y - watcher.y;
        const near = pointer.active && Math.hypot(dx, dy) < SHY;
        // Each one blinks at its own pace
        const blinking = (seconds / mix(3, 7, hash(i, 5)) + hash(i, 6)) % 1;
        const open =
          !near && watcher.nerve < boldness && blinking > 0.03 ? 1 : 0;
        watcher.open +=
          (open - watcher.open) * approach(delta, open ? 0.35 : 0.05);

        const follow = approach(delta, 0.12);
        watcher.look.x += (Math.tanh(dx / 30) - watcher.look.x) * follow;
        watcher.look.y += (Math.tanh(dy / 30) - watcher.look.y) * follow;
      });
    },

    draw({ width, height }, _seconds, put) {
      for (const { x, y, size, open, look } of watchers) {
        if (open < 0.08) continue;
        const tall = size * 0.62 * open;
        const reach = size + 5;
        const bright = mix(0.45, 1, (size - 3) / 6);

        for (const side of [-1, 1]) {
          const middle = x + side * (size + 2);
          const pupil = Math.round(look.x * size * 0.5);

          for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
              const px = middle + dx;
              const py = y + dy;
              if (px < 0 || px >= width || py < 0 || py >= height) continue;
              // The outer corners sit higher
              const v = dy + dx * side * 0.3;
              const lid = tall * (1 - (dx / (size + 0.5)) ** 2);
              const threshold = BAYER[(py % 8) * 8 + (px % 8)];

              if (Math.abs(dx) <= size && Math.abs(v) <= lid) {
                const slit = Math.abs(dx - pupil) <= (size > 4 ? 1 : 0);
                if (slit && Math.abs(v - look.y) < size * 0.55) continue;
                const lit = 1.7 - Math.abs(dx - pupil) / (size * 0.9);
                if (lit > threshold) {
                  put(
                    px,
                    py,
                    size > 5 && Math.abs(dx - pupil) < 4 ? HOT : INK,
                    bright,
                  );
                }
                continue;
              }
              const away = Math.hypot(dx / reach, v / (tall + 4));
              if (clamp(1 - away) * 0.5 * open > threshold) {
                put(px, py, INK, bright * 0.4);
              }
            }
          }
        }
      }
    },
  };
}

type Reed = {
  x: number;
  tall: number;
  alpha: number;
  lean: number;
  // How much of it still stands, from the root up
  life: number;
  burning: boolean;
  // Seconds since it caught, and how many more reeds it can pass that on to
  age: number;
  spread: number;
};

// Reeds on the waterline shy away from the cursor, and burn down where it touches
function wither(): Effect {
  const HORIZON = 0.76;
  const SPACING = 3;
  const TOUCH = 5;
  const CATCH_SECONDS = 0.09;
  const DEAD_SECONDS = 5;

  let reeds: Reed[] = [];

  function ignite(reed: Reed | undefined, spread: number) {
    if (!reed) return;
    if (reed.burning) {
      reed.spread = Math.max(reed.spread, spread);
      return;
    }
    // Only what has mostly grown back can burn again
    if (reed.life < 0.7) return;
    reed.burning = true;
    reed.age = 0;
    reed.spread = spread;
  }

  return {
    reset({ width, height }) {
      reeds = Array.from({ length: Math.floor(width / SPACING) }, (_, i) => {
        const x = i * SPACING + Math.floor(hash(i, 1) * SPACING);
        const away = Math.abs(x - width * 0.55) / 34;
        return {
          x,
          tall: height * mix(0.28, 0.62, hash(i, 2)),
          alpha: mix(0.35, 1, hash(i, 3)),
          lean: 0,
          life: clamp(away ** 2 + hash(i, 4) * 0.12),
          burning: false,
          age: 0,
          spread: 0,
        };
      });
    },

    step({ height, pointer }, seconds, delta) {
      const horizon = height * HORIZON;
      const held = seconds - pointer.moved;

      reeds.forEach((reed, i) => {
        const wind =
          Math.sin(seconds * 0.8 - reed.x * 0.035) * 3 +
          Math.sin(seconds * 1.7 + reed.x * 0.11);
        let push = 0;
        if (pointer.active && pointer.y > horizon - reed.tall - 8) {
          const dx = reed.x - pointer.x;
          push = (dx < 0 ? -1 : 1) * Math.exp(-((dx / 20) ** 2)) * 16;
          if (Math.abs(dx) < TOUCH) ignite(reed, Math.min(60, 3 + held * 10));
        }
        reed.lean += (wind + push - reed.lean) * approach(delta, 0.25);

        if (!reed.burning) {
          reed.life = Math.min(1, reed.life + delta / 6);
          return;
        }
        reed.age += delta;
        reed.life = Math.max(0.04, reed.life - delta / 0.9);
        if (reed.spread >= 1 && reed.age > CATCH_SECONDS) {
          ignite(reeds[i - 1], reed.spread - 1);
          ignite(reeds[i + 1], reed.spread - 1);
          reed.spread = 0;
        }
        if (reed.age > DEAD_SECONDS) reed.burning = false;
      });
    },

    draw({ width, height }, seconds, put) {
      const horizon = Math.round(height * HORIZON);
      for (let x = 0; x < width; x++) put(x, horizon, LINE);

      for (const reed of reeds) {
        const standing = reed.tall * reed.life;
        const falling = reed.burning && reed.life > 0.05;

        for (let up = 1; up < reed.tall; up++) {
          const along = up / reed.tall;
          const x = Math.round(reed.x + reed.lean * along * along);
          const alive = up <= standing;
          const front = falling && Math.abs(up - standing) < 2;
          // What has burned leaves a husk
          const density = alive ? mix(0.35, 1.1, along) : 0.3;
          const color = front ? HOT : alive ? INK : FAINT;
          // Seed heads, a cell wider than the stalk
          const thick = front || (alive && along > 0.84) ? 2 : 1;

          for (let side = 0; side < thick; side++) {
            const px = x + side;
            const y = horizon - up;
            if (px >= 0 && px < width && y >= 0) {
              const threshold = BAYER[(y % 8) * 8 + (px % 8)];
              if (front || density > threshold) {
                put(px, y, color, front ? 1 : reed.alpha);
              }
            }

            if (up % 2) continue;
            const depth = up / 2;
            const below = horizon + depth;
            const mirrored = Math.round(
              px +
                Math.sin(depth * 0.55 - seconds * 1.6) * (0.6 + depth * 0.09),
            );
            if (mirrored < 0 || mirrored >= width || below >= height) continue;
            const fade = 1 - depth / (height - horizon);
            const threshold = BAYER[(below % 8) * 8 + (mirrored % 8)];
            if (fade * (alive ? 0.7 : 0.2) > threshold) {
              put(mirrored, below, color, reed.alpha * 0.7);
            }
          }
        }
      }
    },
  };
}

const effects = { lure, vigil, gaze, wither } satisfies Record<
  string,
  () => Effect
>;

export type CursorEffectName = keyof typeof effects;

export function mountCursorEffect(root: HTMLElement) {
  const canvas = root.querySelector("canvas")!;
  const ctx = canvas.getContext("2d")!;
  const effect = effects[root.dataset.cursorEffect as CursorEffectName]();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const colors = [
    "--ns-accent",
    "--ns-accent-bright",
    "--ns-fg-faint",
    "--waterline",
  ].map(readColor);

  const state: State = {
    width: 0,
    height: 0,
    pointer: { x: 0, y: 0, active: false, moved: 0 },
  };
  let image: ImageData;
  let visible = false;
  let frame = 0;
  let last = 0;

  function layout() {
    const width = Math.round(canvas.clientWidth / CELL);
    const height = Math.round(canvas.clientHeight / CELL);
    if (!width || !height) return false;
    state.width = width;
    state.height = height;
    canvas.width = width;
    canvas.height = height;
    image = ctx.createImageData(width, height);
    effect.reset(state);
    return true;
  }

  function put(x: number, y: number, color: number, alpha = 1) {
    const i = (y * state.width + x) * 4;
    image.data.set(colors[color], i);
    image.data[i + 3] = alpha * 255;
  }

  function draw(seconds: number) {
    image.data.fill(0);
    effect.draw(state, seconds, put);
    ctx.putImageData(image, 0, 0);
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < FRAME_MS - 2) return;
    last = now;
    effect.step(state, now / 1000, Math.min(elapsed, 100) / 1000);
    draw(now / 1000);
  }

  function update() {
    cancelAnimationFrame(frame);
    if (!state.width || !state.height) return;
    if (reducedMotion.matches) {
      effect.reset(state);
      draw(0);
    } else if (visible) {
      frame = requestAnimationFrame(tick);
    }
  }

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    state.pointer = {
      x: ((event.clientX - rect.left) / rect.width) * state.width,
      y: ((event.clientY - rect.top) / rect.height) * state.height,
      active: true,
      moved: performance.now() / 1000,
    };
  });
  for (const type of ["pointerleave", "pointercancel"]) {
    canvas.addEventListener(type, () => {
      state.pointer.active = false;
    });
  }

  onAccentChange(() => {
    colors[INK] = readColor("--ns-accent");
    colors[HOT] = readColor("--ns-accent-bright");
    if (reducedMotion.matches) update();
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
