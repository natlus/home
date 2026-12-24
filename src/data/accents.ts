// nice-shot's accent presets (derived in OKLCH from https://github.com/natlus/nice-shot)
export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
  base: string;
  isDefault?: boolean;
}

export const accents: AccentPreset[] = [
  { id: "oresund", name: "öresund", hex: "#ff8a3d", base: "#ff9a5e", isDefault: true },
  { id: "vesper", name: "vesper", hex: "#ffc799", base: "#ffc799" },
  { id: "amber", name: "amber", hex: "#f0c078", base: "#f0c078" },
  { id: "sage", name: "sage", hex: "#93d4a8", base: "#93d4a8" },
  { id: "mint", name: "mint", hex: "#8ad4c8", base: "#8ad4c8" },
  { id: "ice", name: "ice", hex: "#8fc4f5", base: "#8fc4f5" },
  { id: "lavender", name: "lavender", hex: "#c2a8f5", base: "#c2a8f5" },
  { id: "rose", name: "rose", hex: "#f2a0b8", base: "#f2a0b8" },
  { id: "coral", name: "coral", hex: "#f09a8e", base: "#f39d91" },
  { id: "mono", name: "mono", hex: "#c8c8c8", base: "#c8c8c8" },
];

export type AccentId = (typeof accents)[number]["id"];

export const DEFAULT_ACCENT_ID: AccentId = "oresund";

export function isAccentId(value: string | null | undefined): value is AccentId {
  return accents.some((preset) => preset.id === value);
}
