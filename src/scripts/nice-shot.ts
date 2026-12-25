// Runs nice-shot's own generator (wasm/src/web.blood), in the browser and at build time
export interface Theme {
  contrast: { role: string; hex: string; on: string; ratio: number }[];
  tools: { id: string; files: { path: string; content: string }[] }[];
}

export interface ThemeOptions {
  // A preset's id or a hex color
  accent: string;
  brightStrings: boolean;
  italicComments: boolean;
}

interface Exports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors?: () => void;
  blood_alloc: (size: number, align: number) => number;
  blood_free: (pointer: number, size: number) => void;
  nice_shot_generate: (
    accent: number,
    accentLength: number,
    brightStrings: number,
    italicComments: number,
    out: number,
    outLength: number,
  ) => number;
}

// Every file for an accent comes to about 80 KB
const OUT_SIZE = 1 << 20;

export async function loadGenerator(bytes: BufferSource) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const wasm = instance.exports as unknown as Exports;
  wasm.__wasm_call_ctors?.();

  function alloc(size: number) {
    const pointer = wasm.blood_alloc(size, 16) >>> 0;
    if (!pointer) throw new Error("nice-shot is out of memory");
    return pointer;
  }

  const out = alloc(OUT_SIZE);

  return (options: ThemeOptions): Theme => {
    const accent = new TextEncoder().encode(options.accent);
    const input = alloc(accent.length);
    new Uint8Array(wasm.memory.buffer, input, accent.length).set(accent);
    const length = wasm.nice_shot_generate(
      input,
      accent.length,
      Number(options.brightStrings),
      Number(options.italicComments),
      out,
      OUT_SIZE,
    );
    wasm.blood_free(input, accent.length);
    if (length < 0) throw new Error(`nice-shot failed with ${length}`);

    return JSON.parse(
      new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, out, length)),
    );
  };
}

export function formatRatio(ratio: number) {
  return ratio.toFixed(1);
}

export function wcagLevel(ratio: number) {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  return "below AA";
}
