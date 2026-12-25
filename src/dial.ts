/**
 * A tape of ticks that slides under a fixed needle, like a radio's tuning dial.
 * It is a native scroller, so touch gets its usual flick and snap; mouse dragging and keys are added.
 */
const GAP = 12; // px between ticks, matches .tick in the styles

export interface DialOptions { min: number; max: number; label: string; marks: number[]; input: (n: number) => void; settled: () => void }

export class Dial {
  private tape = Object.assign(document.createElement("div"), { className: "tape" });
  private value: number;
  /** Only movement the player started may change the value; hiding or resizing also moves the scroller. */
  private moving = false;
  private timer = 0;

  constructor(private host: HTMLElement, private o: DialOptions) {
    this.value = o.min;
    for (let n = o.min; n <= o.max; n++) {
      const t = document.createElement("i");
      t.className = `tick${n % 10 === 0 ? " ten" : n % 5 === 0 ? " five" : ""}${o.marks.includes(n) ? " mark" : ""}`;
      if (n % 10 === 0) t.dataset.n = `${n}`;
      this.tape.append(t);
    }
    host.append(this.tape);
    host.tabIndex = 0; this.tape.tabIndex = -1;
    host.setAttribute("role", "slider"); host.ariaLabel = o.label;
    host.ariaValueMin = `${o.min}`; host.ariaValueMax = `${o.max}`;

    this.tape.addEventListener("scroll", () => this.scrolled(), { passive: true });
    for (const e of ["touchstart", "wheel"]) this.tape.addEventListener(e, () => { this.moving = true; this.rest(); }, { passive: true });
    this.tape.addEventListener("pointerdown", (e) => this.grab(e));
    host.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -999, End: 999 }[e.key];
      if (!by) return;
      e.preventDefault();
      this.pick(this.value + by);
      this.align(); this.rest();
    });
    new ResizeObserver(() => { if (!this.moving) this.align(); }).observe(this.tape);
  }

  set(n: number, text: string) {
    this.value = n;
    this.host.ariaValueNow = `${n}`; this.host.ariaValueText = text;
    if (this.under() !== n) this.align();
  }

  private clamp(n: number) { return Math.min(this.o.max, Math.max(this.o.min, n)); }
  private under() { return this.clamp(this.o.min + Math.round(this.tape.scrollLeft / GAP)); }
  private align() { this.tape.scrollLeft = (this.value - this.o.min) * GAP; }
  private pick(n: number) {
    const to = this.clamp(n);
    if (to !== this.value) this.o.input(to); // the owner answers with set()
  }
  private scrolled() {
    if (!this.moving) { if (this.tape.clientWidth && this.under() !== this.value) this.align(); return; }
    this.pick(this.under());
    this.rest();
  }
  /** Called with every movement; runs once they stop. */
  private rest() {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (this.tape.classList.contains("held")) return;
      this.moving = false; this.align(); this.o.settled();
    }, 220);
  }

  /** Mouse: drag the tape, or click a tick to bring it under the needle. */
  private grab(e: PointerEvent) {
    if (e.pointerType !== "mouse" || e.button) return;
    e.preventDefault(); this.host.focus({ preventScroll: true });
    const tape = this.tape, from = e.clientX, at = tape.scrollLeft;
    let dragged = false;
    tape.setPointerCapture(e.pointerId); tape.classList.add("held"); this.moving = true;
    const move = (m: PointerEvent) => { if (Math.abs(m.clientX - from) > 3) dragged = true; if (dragged) tape.scrollLeft = at - (m.clientX - from); };
    const drop = () => {
      tape.removeEventListener("pointermove", move); tape.classList.remove("held");
      const box = tape.getBoundingClientRect(), n = dragged ? this.under() : this.clamp(this.under() + Math.round((from - box.left - box.width / 2) / GAP));
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      tape.scrollTo({ left: (n - this.o.min) * GAP, behavior: calm ? "auto" : "smooth" });
      this.rest();
    };
    tape.addEventListener("pointermove", move);
    tape.addEventListener("lostpointercapture", drop, { once: true });
  }
}
