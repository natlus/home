const DEFAULT_TRAIL = ["projects", "nice-shot", "darkroom"];

export function mountBreadcrumb(root: HTMLElement): void {
  const list = root.querySelector<HTMLElement>("[data-bc-items]");
  const frame = root.querySelector<HTMLElement>("[data-bc-frame]");
  const mode = root.dataset.bcMode ?? "trail";
  if (!list) return;

  let depth = DEFAULT_TRAIL.length - 1;

  function moveFrame(target: HTMLElement | null) {
    if (!frame) return;
    if (!target) {
      frame.hidden = true;
      return;
    }
    frame.hidden = false;
    frame.style.setProperty("--x", `${target.offsetLeft}px`);
    frame.style.setProperty("--width", `${target.offsetWidth}px`);
  }

  function render() {
    const buttons = [...list!.querySelectorAll<HTMLButtonElement>("[data-bc-step]")];
    buttons.forEach((button) => {
      const step = Number(button.dataset.bcStep);
      const isReset = button.dataset.bcReset === "true";

      if (isReset) {
        button.hidden = depth > 0;
        return;
      }

      if (mode === "back") {
        // Only show the immediate parent
        button.hidden = step !== depth - 1;
      } else {
        button.hidden = step >= depth;
      }
    });

    // Show separators only between visible trail items
    list!.querySelectorAll<HTMLElement>("[data-bc-sep]").forEach((sep) => {
      const after = Number(sep.dataset.bcSep);
      sep.hidden = after >= depth - 1;
    });

    moveFrame(null);
  }

  list.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-bc-step]",
    );
    if (!button) return;

    if (button.dataset.bcReset === "true") {
      depth = DEFAULT_TRAIL.length - 1;
    } else {
      depth = Number(button.dataset.bcStep);
    }
    render();
  });

  if (frame) {
    list.addEventListener("pointerover", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
        "[data-bc-step]",
      );
      if (button && !button.hidden) moveFrame(button);
    });
    list.addEventListener("focusin", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
        "[data-bc-step]",
      );
      if (button && !button.hidden) moveFrame(button);
    });
    list.addEventListener("pointerleave", () => moveFrame(null));
    list.addEventListener("focusout", (event) => {
      if (!list.contains(event.relatedTarget as Node | null)) {
        moveFrame(null);
      }
    });
  }

  render();
}
