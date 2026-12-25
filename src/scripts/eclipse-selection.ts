type Box = {
  host: HTMLElement;
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type Layer = {
  root: HTMLElement;
  coronas: HTMLElement[];
  cores: HTMLElement;
  count: number;
};

// Surfaces with a background of their own, which would cover the page's layer
const SURFACE = ".pixel-stage, .pixel-tile, .code";
// Inline text with a background, which steps aside for the void instead, so the
// void can join up with the text around it
const GROUND = ".desync:has(.desync-text)";
// Selection demos draw their own
const SKIP = "[data-selection], .sr-only";

function element(className: string, parent: HTMLElement) {
  const span = document.createElement("span");
  span.className = className;
  parent.append(span);
  return span;
}

// Whole device pixels, so no seams show between lines at fractional zooms
function snap(value: number) {
  return Math.round(value * devicePixelRatio) / devicePixelRatio;
}

function selectedNodes(range: Range) {
  const root = range.commonAncestorContainer;
  if (root instanceof Text) return [root];
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (range.intersectsNode(node)) nodes.push(node);
    else if (nodes.length) break;
  }
  return nodes;
}

function measure(range: Range, grounds: Set<HTMLElement>) {
  const boxes: Box[] = [];
  const part = document.createRange();
  for (const node of selectedNodes(range)) {
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIP)) continue;
    // Between elements it's only formatting, but in code it's part of the line
    if (!node.data.trim() && !parent.closest("pre")) continue;
    if (
      !parent.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      })
    ) {
      continue;
    }
    const style = getComputedStyle(parent);
    if (style.userSelect === "none") continue;

    part.selectNodeContents(node);
    if (node === range.startContainer) part.setStart(node, range.startOffset);
    if (node === range.endContainer) part.setEnd(node, range.endOffset);
    const host = parent.closest<HTMLElement>(SURFACE) ?? document.body;
    const ground = parent.closest<HTMLElement>(GROUND);
    if (ground) grounds.add(ground);
    const lineHeight = parseFloat(style.lineHeight) || 0;

    for (const rect of part.getClientRects()) {
      if (!rect.width) continue;
      // As tall as the line, so the lines of a paragraph close up into one void
      const middle = rect.top + rect.height / 2;
      const half = Math.max(lineHeight, rect.height) / 2;
      const top = middle - half;
      const bottom = middle + half;
      const last = boxes.at(-1);
      if (
        last?.host === host &&
        Math.abs(last.top + last.bottom - top - bottom) < 6 &&
        Math.abs(rect.left - last.right) < 2
      ) {
        last.right = rect.right;
        last.top = Math.min(last.top, top);
        last.bottom = Math.max(last.bottom, bottom);
      } else {
        boxes.push({ host, left: rect.left, top, right: rect.right, bottom });
      }
    }
  }
  return boxes;
}

// ::selection can't draw a rim or a corona, so they go in a layer behind the
// text. The coronas share two animated groups, however much is selected.
export function mountEclipseSelection() {
  const layers = new Map<HTMLElement, Layer>();
  let grounds = new Set<HTMLElement>();
  let frame = 0;

  function layerFor(host: HTMLElement) {
    let layer = layers.get(host);
    if (!layer) {
      const root = element("eclipse-layer", host);
      root.setAttribute("aria-hidden", "true");
      layer = {
        root,
        coronas: [
          element("eclipse-coronas", root),
          element("eclipse-coronas", root),
        ],
        cores: element("eclipse-cores", root),
        count: 0,
      };
      layers.set(host, layer);
    }
    return layer;
  }

  function render() {
    frame = 0;
    const selection = getSelection();
    const boxes: Box[] = [];
    const selected = new Set<HTMLElement>();
    if (selection && !selection.isCollapsed) {
      for (let i = 0; i < selection.rangeCount; i++) {
        boxes.push(...measure(selection.getRangeAt(i), selected));
      }
    }

    // Reads every position before writing any
    const origins = new Map<HTMLElement, DOMRect>();
    for (const { host } of boxes) {
      if (!origins.has(host)) {
        origins.set(host, layerFor(host).root.getBoundingClientRect());
      }
    }
    for (const layer of layers.values()) layer.count = 0;

    for (const ground of grounds) {
      if (!selected.has(ground)) delete ground.dataset.selected;
    }
    for (const ground of selected) ground.dataset.selected = "";
    grounds = selected;

    for (const { host, left, top, right, bottom } of boxes) {
      const layer = layerFor(host);
      const { coronas, cores } = layer;
      const origin = origins.get(host)!;
      const index = layer.count++;
      const group = coronas[index % 2];
      const x = snap(left - origin.left);
      const y = snap(top - origin.top);
      const width = snap(right - origin.left) - x;
      const height = snap(bottom - origin.top) - y;
      const css = `left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
      const corona =
        group.children[index >> 1] ?? element("eclipse-corona", group);
      const core = cores.children[index] ?? element("eclipse-core", cores);
      for (const box of [corona, core]) {
        if (box.getAttribute("style") !== css) box.setAttribute("style", css);
      }
    }

    for (const { coronas, cores, count } of layers.values()) {
      while (cores.children.length > count) cores.lastChild!.remove();
      coronas.forEach((group, i) => {
        const size = Math.ceil((count - i) / 2);
        while (group.children.length > size) group.lastChild!.remove();
      });
    }
  }

  function schedule() {
    frame ||= requestAnimationFrame(render);
  }

  document.documentElement.dataset.eclipse = "";
  document.addEventListener("selectionchange", schedule);
  new ResizeObserver(schedule).observe(document.body);
  document.fonts.ready.then(schedule);
}
