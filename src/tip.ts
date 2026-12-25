import type { Explanation } from "./rules";

/**
 * Explains a value beside it: on hover or keyboard focus, or pinned open by a click or tap.
 * A pinned tip can also hold an action.
 */
export class Tip {
  private box = Object.assign(document.createElement("div"), { id: "tip", hidden: true });
  private anchor: HTMLElement | null = null;
  private pinned = false;
  private timer = 0;
  private touch = false;

  constructor(private draw: (e: Explanation) => Node[]) {
    document.body.append(this.box);
    addEventListener("pointerdown", (e) => {
      this.touch = e.pointerType !== "mouse";
      const at = e.target as Node;
      if (this.pinned && !this.box.contains(at) && !this.anchor?.contains(at)) this.close();
    }, true);
    addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (this.box.contains(document.activeElement)) this.anchor?.focus(); this.close(); });
    addEventListener("scroll", () => this.close(), { passive: true });
    addEventListener("resize", () => this.close());
  }

  /** Shows on hover and keyboard focus only; clicks stay with the anchor. */
  hover(anchor: HTMLElement, explain: () => Explanation | null) {
    anchor.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse" || this.pinned) return;
      clearTimeout(this.timer);
      // Once one tip is up, moving to a neighbour swaps it at once.
      this.timer = window.setTimeout(() => this.open(anchor, explain()), this.anchor ? 0 : 140);
    });
    anchor.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse" || this.pinned) return;
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.close(), 60);
    });
    anchor.addEventListener("focus", () => { if (!this.touch && anchor.matches(":focus-visible")) this.open(anchor, explain()); });
    anchor.addEventListener("blur", () => { if (!this.pinned) this.close(); });
  }

  /** Also pins on click or Enter, offering `action`. With nothing to explain yet, the action runs at once. */
  attach(anchor: HTMLElement, explain: () => Explanation | null, action?: { label: string; run: () => void }) {
    this.hover(anchor, explain);
    anchor.addEventListener("click", (e) => {
      const what = explain();
      if (!what) { this.close(); action?.run(); return; }
      if (this.pinned && this.anchor === anchor) return this.close();
      this.open(anchor, what, true, action);
      if (e.detail === 0) this.box.querySelector("button")?.focus(); // keyboard
    });
  }

  close() {
    clearTimeout(this.timer);
    this.anchor?.removeAttribute("aria-describedby");
    this.anchor = null; this.pinned = false; this.box.hidden = true;
  }

  private open(anchor: HTMLElement, what: Explanation | null, pin = false, action?: { label: string; run: () => void }) {
    this.close();
    if (!what) return;
    this.anchor = anchor; this.pinned = pin;
    this.box.replaceChildren(...this.draw(what));
    if (pin && action) {
      const button = Object.assign(document.createElement("button"), { type: "button", textContent: action.label });
      button.onclick = () => { this.close(); action.run(); };
      this.box.append(button);
    }
    this.box.setAttribute("role", pin ? "group" : "tooltip");
    this.box.classList.toggle("pinned", pin);
    anchor.setAttribute("aria-describedby", "tip");
    this.box.hidden = false;
    const a = anchor.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = this.box, gap = 6;
    const below = a.bottom + gap + h <= innerHeight - gap;
    const y = below ? a.bottom + gap : Math.max(gap, a.top - gap - h);
    this.box.style.left = `${Math.max(gap, Math.min(innerWidth - w - gap, a.left + a.width / 2 - w / 2))}px`;
    this.box.style.top = `${y}px`;
  }
}
