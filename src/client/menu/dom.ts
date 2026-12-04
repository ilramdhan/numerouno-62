// Tiny DOM helper shared by the menu screens.
/** Creates an element with a class and optional text; extra attributes via `attrs`. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', attrs: Record<string, string> = {}): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
/** A screen: its root element and a refresh hook the menu calls after every state change. */
export type Screen = { root: HTMLElement; update(): void };
