export function mountSubnav(root: HTMLElement): void {
  const title = root.querySelector<HTMLElement>("[data-subnav-title]");
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("button")];

  function sync() {
    const index = buttons.findIndex((button) =>
      button.hasAttribute("aria-current"),
    );
    const current = buttons[index];
    if (!current) return;

    root.style.setProperty("--index", String(index));
    root.style.setProperty("--x", `${current.offsetLeft}px`);
    root.style.setProperty("--width", `${current.offsetWidth}px`);
  }

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      buttons.forEach((other) => other.removeAttribute("aria-current"));
      button.setAttribute("aria-current", "page");

      if (title) {
        const label = button.dataset.label ?? "";
        title.textContent = label;
        title.dataset.text = label;
      }
      sync();
    });
  });

  window.addEventListener("resize", sync);
  // The labels change width when the font arrives
  void document.fonts.ready.then(sync);
  sync();
}
