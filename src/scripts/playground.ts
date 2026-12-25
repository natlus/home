import wasmUrl from "../assets/nice-shot.wasm?url";
import { accents } from "../data/accents";
import { tools } from "../data/nice-shot";
import { getAccent, onAccentChange } from "./accent";
import { triggerDownload } from "./download";
import { highlight } from "./highlight";
import { formatRatio, loadGenerator, type Theme, wcagLevel } from "./nice-shot";

// An accent is a preset's id, or a hex color. Presets can be given as either.
function parseAccent(text: string | null) {
  const value = text?.trim().toLowerCase() ?? "";
  const hex = `#${value.replace("#", "")}`;
  const preset = accents.find(
    ({ id, hex: seed }) => id === value || seed === hex,
  );
  return preset?.id ?? (/^#[0-9a-f]{6}$/.test(hex) ? hex : null);
}

export async function mountPlayground(root: HTMLElement) {
  const get = <T extends HTMLElement>(name: string) =>
    root.querySelector<T>(`[data-${name}]`)!;
  const hexInput = get<HTMLInputElement>("hex");
  const colorInput = get<HTMLInputElement>("color");
  const error = get("error");
  const strings = get<HTMLInputElement>("strings");
  const italics = get<HTMLInputElement>("italics");
  const output = get("output");
  const target = get("target");
  const next = get("next");
  const status = get("status");
  const nvimFiles = get("nvim-files").querySelector("fieldset")!;
  const rows = [...root.querySelectorAll<HTMLElement>("[data-contrast]")];
  // Includes the strip in the footer
  const bands = document.querySelectorAll<HTMLElement>("[data-accent-pick]");

  const params = new URLSearchParams(location.search);
  // A link's accent only applies here, it doesn't change the rest of the site
  let accent = parseAccent(params.get("accent")) ?? getAccent();
  strings.checked = params.get("strings") === "fg-bright";
  italics.checked = params.get("italics") !== "off";

  const checked = (name: string) =>
    root.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)!
      .value;

  // Browsers can restore the picked tabs on reload
  root.querySelectorAll<HTMLElement>("[data-panels]").forEach((panels) => {
    const name = panels.dataset.panels!;
    const show = () => {
      const id = checked(name);
      panels
        .querySelectorAll<HTMLElement>("[data-panel]")
        .forEach((panel) => (panel.hidden = panel.dataset.panel !== id));
    };
    show();
    root.addEventListener("change", (event) => {
      if ((event.target as HTMLInputElement).name === name) show();
    });
  });

  let generate: Awaited<ReturnType<typeof loadGenerator>>;
  try {
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error(`${wasmUrl}: ${response.status}`);
    generate = await loadGenerator(await response.arrayBuffer());
  } catch (cause) {
    console.error(cause);
    error.textContent =
      "the generator didn't load, so this is the default theme. reload to try again.";
    return;
  }

  // Comes after the site's own styles, so it wins over them
  const style = document.createElement("style");
  document.head.append(style);
  let theme: Theme;

  function file() {
    const tool = theme.tools.find(({ id }) => id === checked("tool"))!;
    return tool.id === "nvim"
      ? tool.files.find(({ path }) => path === checked("nvim-file"))!
      : tool.files[0];
  }

  function showFile() {
    const tool = tools.find(({ id }) => id === checked("tool"))!;
    const { path, content } = file();
    nvimFiles.hidden = tool.id !== "nvim";
    target.textContent = tool.id === "nvim" ? tool.target + path : tool.target;
    next.textContent = `then ${tool.next}`;
    status.textContent = "";
    if (output.textContent !== content) {
      output.innerHTML = highlight(content, path);
      output.parentElement!.scrollTo(0, 0);
    }
  }

  function render() {
    theme = generate({
      accent,
      brightStrings: strings.checked,
      italicComments: italics.checked,
    });
    style.textContent = theme.tools.find(
      ({ id }) => id === "css",
    )!.files[0].content;

    theme.contrast.forEach(({ hex, ratio }, i) => {
      const cells = rows[i].children;
      cells[1].textContent = hex;
      cells[3].textContent = formatRatio(ratio);
      cells[4].textContent = wcagLevel(ratio);
    });

    const hex = accents.find(({ id }) => id === accent)?.hex ?? accent;
    colorInput.value = hex;
    // Leaves what's being typed alone
    if (parseAccent(hexInput.value) !== accent) hexInput.value = hex;
    hexInput.removeAttribute("aria-invalid");
    error.textContent = "";
    for (const band of bands) {
      const active = String(band.dataset.accentPick === accent);
      band.setAttribute("aria-pressed", active);
      band.dataset.active = active;
    }
    showFile();

    const query = new URLSearchParams({ accent: accent.replace("#", "") });
    if (strings.checked) query.set("strings", "fg-bright");
    if (!italics.checked) query.set("italics", "off");
    history.replaceState(history.state, "", `?${query}${location.hash}`);
  }

  function pick(next: string) {
    accent = next;
    render();
  }

  onAccentChange(pick);
  colorInput.addEventListener("input", () => {
    pick(parseAccent(colorInput.value)!);
  });
  hexInput.addEventListener("input", () => {
    const next = parseAccent(hexInput.value);
    if (next) pick(next);
  });
  // Waits until you're done typing before it complains
  hexInput.addEventListener("change", () => {
    if (parseAccent(hexInput.value)) return;
    hexInput.setAttribute("aria-invalid", "true");
    error.textContent = "not a hex color. it should look like #8fc4f5.";
  });
  strings.addEventListener("change", render);
  italics.addEventListener("change", render);
  root.addEventListener("change", (event) => {
    const { name } = event.target as HTMLInputElement;
    if (name === "tool" || name === "nvim-file") showFile();
  });

  get("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(file().content);
      status.textContent = "copied";
    } catch {
      status.textContent = "couldn't copy. select the text instead.";
    }
  });
  get("download").addEventListener("click", () => {
    const { path, content } = file();
    // Not text/plain, which makes some browsers add .txt
    const blob = new Blob([content], { type: "application/octet-stream" });
    triggerDownload(blob, path.split("/").at(-1)!);
  });

  render();
}
