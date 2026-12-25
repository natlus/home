// How far you can scroll from a link's target before it stops being current
const HOLD_DISTANCE = 40;

function placeMarker(marker: HTMLElement, link: HTMLElement) {
  marker.style.setProperty("--y", `${link.offsetTop}px`);
  marker.style.setProperty("--width", `${link.offsetWidth}px`);
  marker.style.setProperty("--height", `${link.offsetHeight}px`);
  marker.hidden = false;
}

// Moves the marker to whatever you pick, without going anywhere
export function mountOnThisPagePreview(root: HTMLElement) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("button")];
  const marker = root.querySelector<HTMLElement>("[data-marker]");
  if (!buttons.length || !marker) return;

  let current = buttons[0];

  function select(button: HTMLButtonElement) {
    if (!marker) return;
    current.removeAttribute("aria-current");
    button.setAttribute("aria-current", "location");
    current = button;
    placeMarker(marker, button);
  }

  buttons.forEach((button) =>
    button.addEventListener("click", () => select(button)),
  );
  // The buttons change width when the font arrives
  void document.fonts.ready.then(() => select(current));
  select(current);
}

export function mountOnThisPage(nav: HTMLElement) {
  const entries = [...nav.querySelectorAll<HTMLAnchorElement>("a")].flatMap(
    (link) => {
      const target = document.getElementById(link.hash.slice(1));
      return target ? [{ link, target }] : [];
    },
  );
  type Entry = (typeof entries)[number];

  const marker = nav.querySelector<HTMLElement>("[data-marker]");

  if (!entries.length || !marker) return;

  let current: Entry | undefined;
  let held: { entry: Entry; y: number } | undefined;
  let frame = 0;

  // The last entry that has crossed the reading line. The line drops to the
  // bottom of the screen at the end of the page, so the last entries get their
  // turn.
  function findCurrent() {
    const height = window.innerHeight;
    const left =
      document.documentElement.scrollHeight - height - window.scrollY;
    const end = Math.min(1, Math.max(0, 1 - left / height));
    const line = height * (0.25 + 0.75 * end);

    return (
      entries.findLast(
        ({ target }) => target.getBoundingClientRect().top <= line,
      ) ?? entries[0]
    );
  }

  function update() {
    frame = 0;
    if (held && Math.abs(window.scrollY - held.y) > HOLD_DISTANCE) {
      held = undefined;
    }

    const next = held?.entry ?? findCurrent();
    if (marker) placeMarker(marker, next.link);
    if (next === current) return;

    current?.link.removeAttribute("aria-current");
    next.link.setAttribute("aria-current", "location");
    current = next;
  }

  function schedule() {
    frame ||= requestAnimationFrame(update);
  }

  // Entries near the end sit too low to reach the line, so the one you picked
  // wins until you scroll away.
  function hold() {
    const entry = entries.find(({ link }) => link.hash === location.hash);
    held = entry && { entry, y: window.scrollY };
    schedule();
  }

  nav.addEventListener("click", () => requestAnimationFrame(hold));
  window.addEventListener("hashchange", hold);
  window.addEventListener("load", hold);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  // The links change width when the font arrives
  void document.fonts.ready.then(schedule);
  schedule();
}
