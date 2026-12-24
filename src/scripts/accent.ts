import {
  type AccentId,
  DEFAULT_ACCENT_ID,
  isAccentId,
} from "../data/accents";

export const ACCENT_STORAGE_KEY = "ns-accent";
export const ACCENT_EVENT = "ns:accent-change";

export function getAccent(): AccentId {
  const current = document.documentElement.dataset.accent;
  return isAccentId(current) ? current : DEFAULT_ACCENT_ID;
}

export function setAccent(id: AccentId) {
  if (!isAccentId(id)) return;
  if (id === DEFAULT_ACCENT_ID) {
    delete document.documentElement.dataset.accent;
  } else {
    document.documentElement.dataset.accent = id;
  }
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, id);
  } catch {
    // Ignore storage errors in restricted contexts
  }
  window.dispatchEvent(new CustomEvent<AccentId>(ACCENT_EVENT, { detail: id }));
}

export function onAccentChange(callback: (id: AccentId) => void) {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<AccentId>).detail;
    callback(isAccentId(detail) ? detail : getAccent());
  };
  window.addEventListener(ACCENT_EVENT, handler);
  return () => window.removeEventListener(ACCENT_EVENT, handler);
}
