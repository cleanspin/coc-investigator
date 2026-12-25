import type { Explanation } from "./rules";

/**
 * Explains a value beside it: on hover or keyboard focus, or pinned open by a tap.
 * A pinned tip can also hold an action, since a tap no longer rolls.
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
    addEventListener("keydown", (e) => { if (e.key === "Escape") this.close(); });
    addEventListener("scroll", () => this.close(), { passive: true });
    addEventListener("resize", () => this.close());
  }

  attach(anchor: HTMLElement, explain: () => Explanation | null, action?: { label: string; run: () => void }) {
    anchor.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(this.timer);
      // Once one tip is up, moving to a neighbour swaps it at once.
      this.timer = window.setTimeout(() => this.open(anchor, explain()), this.anchor ? 0 : 140);
    });
    anchor.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.close(), 60);
    });
    anchor.addEventListener("focus", () => { if (anchor.matches(":focus-visible") && !this.touch) this.open(anchor, explain()); });
    anchor.addEventListener("blur", () => { if (!this.pinned) this.close(); });
    anchor.addEventListener("click", (e) => {
      const what = explain();
      const tapped = this.touch && e.detail > 0;
      if (what && (tapped || !action)) {
        if (tapped && this.pinned && this.anchor === anchor) this.close();
        else this.open(anchor, what, tapped, action);
      } else if (action) { this.close(); action.run(); }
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
