const DESYNC_LAYERS = ["ghost", "top", "middle", "bottom"];

type Line = { text: string; left: number; right: number; middle: number };

// Colours the held letters, since a sample has no ::selection to do it
const held =
  typeof Highlight !== "undefined" && CSS.highlights ? new Highlight() : null;
if (held) CSS.highlights.set("held", held);

// ::selection can only change colours, so the rest is drawn in a layer behind
// the text, one box per selected line.
export function mountSelection(root: HTMLElement) {
  const text = root.querySelector<HTMLElement>("[data-selection-text]")!;
  const layer = root.querySelector<HTMLElement>("[data-selection-layer]")!;
  const frame = root.querySelector<HTMLElement>("[data-selection-frame]");
  const readout = root.querySelector<HTMLElement>("[data-selection-readout]");
  const node = text.firstChild as Text;
  const style = root.dataset.selection;
  const sample = root.dataset.sample ?? "";
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // Boxes are reused while dragging, so their animations don't restart
  const boxes: HTMLElement[] = [];
  const range = document.createRange();
  let start = Math.max(0, node.data.indexOf(sample));
  let end = start + sample.length;
  // The sample stays until something is selected here for real
  let touched = false;

  function measure() {
    const lines: Line[] = [];
    const char = document.createRange();
    for (let i = start; i < end; i++) {
      char.setStart(node, i);
      char.setEnd(node, i + 1);
      const rect = char.getBoundingClientRect();
      // Spaces that hang off the end of a line
      if (!rect.width) continue;
      const middle = rect.top + rect.height / 2;
      const line = lines.at(-1);
      if (line && Math.abs(line.middle - middle) < rect.height / 2) {
        line.text += node.data[i];
        line.right = rect.right;
      } else {
        lines.push({
          text: node.data[i],
          left: rect.left,
          right: rect.right,
          middle,
        });
      }
    }
    return lines;
  }

  function createBox(index: number) {
    const box = document.createElement("span");
    box.className = "sel-line";
    box.style.setProperty("--line", String(index));
    if (style === "fallout") box.classList.add("fallout");
    if (style === "desync") {
      box.classList.add("desync");
      for (const name of DESYNC_LAYERS) {
        const slice = document.createElement("span");
        slice.className = `sel-slice desync-${name}`;
        box.append(slice);
      }
    }
    layer.append(box);
    return box;
  }

  function place(
    element: HTMLElement,
    left: number,
    top: number,
    width: number,
    height: number,
  ) {
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
    element.style.width = `${width}px`;
    element.style.height = `${height}px`;
  }

  function render() {
    const lines = measure();
    const origin = layer.getBoundingClientRect();
    const height = parseFloat(getComputedStyle(text).lineHeight);

    while (boxes.length > lines.length) boxes.pop()!.remove();
    const tops = lines.map((line, i) => {
      const box = (boxes[i] ??= createBox(i));
      const top = Math.round(line.middle - origin.top - height / 2);
      place(box, line.left - origin.left, top, line.right - line.left, height);
      for (const slice of box.children) {
        (slice as HTMLElement).dataset.text = line.text;
      }
      return top;
    });

    root.toggleAttribute("data-held", lines.length > 0);
    if (lines.length) {
      range.setStart(node, start);
      range.setEnd(node, end);
      held?.add(range);
    } else {
      held?.delete(range);
    }

    if (frame) {
      frame.hidden = !lines.length;
      if (lines.length) {
        const left = Math.min(...lines.map((line) => line.left));
        const right = Math.max(...lines.map((line) => line.right));
        place(
          frame,
          left - origin.left,
          tops[0],
          right - left,
          tops[tops.length - 1] + height - tops[0],
        );
      }
    }
    if (readout) {
      const size = lines.length ? end - start : 0;
      readout.textContent = `// 0x${size.toString(16).padStart(2, "0")}`;
    }
  }

  function burnIn() {
    for (const box of boxes) {
      const ghost = box.cloneNode() as HTMLElement;
      ghost.className = "sel-ghost";
      ghost.addEventListener("animationend", (event) => {
        if (event.animationName === "sel-decay") ghost.remove();
      });
      layer.append(ghost);
    }
  }

  function update() {
    const selection = getSelection();
    let nextStart = 0;
    let nextEnd = 0;
    if (selection?.rangeCount && !selection.isCollapsed) {
      const selected = selection.getRangeAt(0);
      if (selected.intersectsNode(node)) {
        // A boundary past either end of the text clamps to that end
        const whole = document.createRange();
        whole.selectNodeContents(node);
        nextStart =
          selected.compareBoundaryPoints(Range.START_TO_START, whole) > 0
            ? selected.startOffset
            : 0;
        nextEnd =
          selected.compareBoundaryPoints(Range.END_TO_END, whole) < 0
            ? selected.endOffset
            : node.length;
      }
    }

    const selecting = nextEnd > nextStart;
    if (!selecting && !touched) return;
    if (selecting) touched = true;
    if (nextStart === start && nextEnd === end) return;
    if (!selecting && style === "afterimage" && !reducedMotion.matches) {
      burnIn();
    }
    start = nextStart;
    end = nextEnd;
    render();
  }

  document.addEventListener("selectionchange", update);
  new ResizeObserver(render).observe(text);
  document.fonts.ready.then(render);
}
