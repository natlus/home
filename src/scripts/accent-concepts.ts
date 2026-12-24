import { type AccentId, accents } from "../data/accents";
import { getAccent, onAccentChange, setAccent } from "./accent";

const byId = new Map(accents.map((preset) => [preset.id, preset]));

function presetOf(id: AccentId) {
  return byId.get(id) ?? accents[0];
}

function stepAccent(current: AccentId, delta: number): AccentId {
  const index = accents.findIndex((preset) => preset.id === current);
  const next = (index + delta + accents.length) % accents.length;
  return accents[next].id;
}

export function mountAccentConcepts(root: ParentNode = document) {
  const stages = root.querySelectorAll<HTMLElement>("[data-accent-concept]");

  stages.forEach((stage) => {
    const kind = stage.dataset.accentConcept;
    const readoutName = stage.querySelector<HTMLElement>("[data-readout-name]");
    const readoutHex = stage.querySelector<HTMLElement>("[data-readout-hex]");
    const buttons = [
      ...stage.querySelectorAll<HTMLButtonElement>("[data-accent-pick]"),
    ];

    let hovered: AccentId | null = null;

    function updateReadout(id: AccentId) {
      const preset = presetOf(id);
      if (readoutName) readoutName.textContent = preset.name;
      if (readoutHex) readoutHex.textContent = preset.hex;
    }

    function sync(active: AccentId) {
      for (const button of buttons) {
        const isCurrent = button.dataset.accentPick === active;
        button.setAttribute("aria-pressed", String(isCurrent));
        button.dataset.active = isCurrent ? "true" : "false";
      }
      if (!hovered) updateReadout(active);
    }

    for (const button of buttons) {
      const id = button.dataset.accentPick as AccentId;
      button.addEventListener("click", () => {
        setAccent(id);
        if (kind === "index") {
          const panel = stage.querySelector<HTMLElement>("[data-index-panel]");
          const trigger = stage.querySelector<HTMLButtonElement>(
            "[data-index-trigger]",
          );
          if (panel && trigger) {
            panel.hidden = true;
            trigger.setAttribute("aria-expanded", "false");
          }
        }
      });

      if (kind === "vessel" || kind === "waterline") {
        button.addEventListener("pointerenter", () => {
          hovered = id;
          updateReadout(id);
        });
        button.addEventListener("pointerleave", () => {
          hovered = null;
          updateReadout(getAccent());
        });
        button.addEventListener("focus", () => {
          hovered = id;
          updateReadout(id);
        });
        button.addEventListener("blur", () => {
          hovered = null;
          updateReadout(getAccent());
        });
      }
    }

    if (kind === "reticle") {
      const chamber = stage.querySelector<HTMLElement>("[data-reticle-chamber]");
      const triggerFlash = () => {
        if (!chamber) return;
        chamber.dataset.locking = "true";
        window.setTimeout(() => {
          delete chamber.dataset.locking;
        }, 180);
      };

      stage
        .querySelector<HTMLButtonElement>("[data-accent-prev]")
        ?.addEventListener("click", () => {
          triggerFlash();
          setAccent(stepAccent(getAccent(), -1));
        });

      stage
        .querySelector<HTMLButtonElement>("[data-accent-next]")
        ?.addEventListener("click", () => {
          triggerFlash();
          setAccent(stepAccent(getAccent(), 1));
        });

      stage
        .querySelector<HTMLButtonElement>("[data-accent-cycle]")
        ?.addEventListener("click", () => {
          triggerFlash();
          setAccent(stepAccent(getAccent(), 1));
        });
    }

    if (kind === "index") {
      const trigger = stage.querySelector<HTMLButtonElement>(
        "[data-index-trigger]",
      );
      const panel = stage.querySelector<HTMLElement>("[data-index-panel]");
      if (trigger && panel) {
        trigger.addEventListener("click", () => {
          const open = panel.hidden;
          panel.hidden = !open;
          trigger.setAttribute("aria-expanded", String(open));
        });
      }
    }

    sync(getAccent());
    onAccentChange(sync);
  });
}
