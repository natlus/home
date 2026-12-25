function formatReadout(kind: string, value: number): string {
  switch (kind) {
    case "reflection":
      return `${String(value).padStart(2, "0")}m`;
    case "specimen": {
      const hex = Math.round((value / 100) * 255)
        .toString(16)
        .padStart(2, "0");
      return `// 0x${hex}`;
    }
    case "eclipse":
      return `${value}%`;
    case "desync": {
      const hz = (40 + (value / 100) * 59.9).toFixed(1);
      return `${hz}hz`;
    }
    case "tuner": {
      const mhz = (88 + (value / 100) * 20).toFixed(1);
      return `${mhz} mhz`;
    }
    default:
      return String(value);
  }
}

export function mountSlider(root: HTMLElement): void {
  const input = root.querySelector<HTMLInputElement>('input[type="range"]');
  const readout = root.querySelector<HTMLElement>("[data-slider-readout]");
  if (!input) return;

  const kind = root.dataset.slider ?? "";

  const sync = () => {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const val = Number(input.value);
    const ratio = max > min ? (val - min) / (max - min) : 0;

    root.style.setProperty("--ratio", ratio.toFixed(4));
    root.style.setProperty("--pct", `${(ratio * 100).toFixed(2)}%`);

    if (readout) {
      readout.textContent = formatReadout(kind, val);
    }
  };

  const startDrag = () => {
    root.dataset.dragging = "true";
  };

  const endDrag = () => {
    delete root.dataset.dragging;
  };

  input.addEventListener("input", sync);
  input.addEventListener("pointerdown", startDrag);
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  sync();
}
