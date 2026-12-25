import type { Explanation, State } from "./rules";
import {
  addSpeciality, baseOf, choices, CREDIT, CUSTOM, explainPool, explainSkill, FAMILIES, FORMULAS, formulaText, interestSkills,
  jobOf, JOBS, poolLeft, poolTotal, setOccupation, setPick, setPoints, skillTotal, slotSkills, specialities, type Pool,
} from "./skills";
import type { Tip } from "./tip";
import { complete } from "./roster";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") =>
  Object.assign(document.createElement(tag), { className, textContent: text });
const button = (className: string, text: string, label = text) => {
  const b = el("button", className, text);
  b.type = "button"; b.ariaLabel = label;
  return b;
};
/** Repeats while held, so big amounts don't need dozens of taps. */
function holdable(b: HTMLButtonElement, step: () => void) {
  let timer = 0, held = false;
  const stop = () => clearTimeout(timer);
  b.onpointerdown = () => {
    held = false;
    const again = () => { if (b.disabled || !b.isConnected) return; held = true; step(); timer = window.setTimeout(again, 80); };
    timer = window.setTimeout(again, 380);
  };
  b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
  b.oncontextmenu = (e) => e.preventDefault();
  b.onclick = () => { stop(); if (!held) step(); held = false; };
}

const NEW = "+"; // option value prefix: type in a speciality of this family

export class SkillsView {
  private pool: Pool = "job";
  private built = "";
  private rows: { id: string | null; update: () => void }[] = [];
  private job = el("select"); private formula = el("select");
  private how = el("p", "how-points");
  private body = el("div"); private list = el("div", "skills");
  private tabs: Record<Pool, HTMLButtonElement> = { job: button("tab", ""), own: button("tab", "") };

  constructor(host: HTMLElement, private state: () => State, private changed: () => void, private tip: Tip, private busy: () => boolean) {
    this.job.id = "occupation"; this.job.ariaLabel = "Occupation";
    this.job.append(new Option("Choose an occupation", ""), ...Object.keys(JOBS).map((n) => new Option(n)), new Option("Something else", CUSTOM));
    this.job.onchange = () => { setOccupation(state(), this.job.value); this.pool = "job"; changed(); };
    this.formula.ariaLabel = "Point formula";
    this.formula.append(...FORMULAS.map((f) => new Option(f ? `EDU×2 + ${f}×2` : "EDU×4", f)));
    this.formula.onchange = () => { state().formula = this.formula.value; changed(); };
    const head = el("div", "job"), label = el("label", "", "Occupation");
    label.htmlFor = "occupation";
    head.append(label, this.job, this.formula);
    const bar = el("div", "tabs");
    for (const pool of ["job", "own"] as const) {
      this.tabs[pool].onclick = () => { this.pool = pool; this.render(); };
      tip.hover(this.tabs[pool], () => explainPool(state(), pool));
      bar.append(this.tabs[pool]);
    }
    this.body.append(bar, this.list);
    host.append(head, this.how, this.body);
  }

  render() {
    const s = this.state(), j = jobOf(s), ready = complete(s) && !this.busy();
    this.job.value = s.occupation;
    this.formula.hidden = s.occupation !== CUSTOM; this.formula.value = s.formula;
    const total = poolTotal(s, "job");
    this.how.textContent = !j ? "What your investigator does for a living. It sets how many points you get and which eight skills they go to."
      : `${ready && total !== null ? `${total} points: ` : "Points: "}${formulaText(ready ? s : { ...s, rolls: {} })}. Credit Rating ${j.credit[0]} to ${j.credit[1]}.`;
    this.body.hidden = !ready;
    if (!ready) return;
    if (!j) this.pool = "own";
    this.tabs.job.hidden = !j;
    for (const pool of ["job", "own"] as const) {
      const left = poolLeft(s, pool), t = this.tabs[pool];
      t.replaceChildren(el("span", "", pool === "job" ? "Occupation" : "Personal interest"),
        el("b", left < 0 ? "over" : "", left < 0 ? `${-left} too many` : `${left} left`));
      t.ariaPressed = `${this.pool === pool}`;
    }
    const shape = JSON.stringify([this.pool, s.id, s.occupation, s.picks, s.extra]);
    if (shape !== this.built) { this.built = shape; this.build(s); }
    for (const row of this.rows) row.update();
  }

  private build(s: State) {
    const focus = (document.activeElement as HTMLElement | null)?.dataset.slot;
    this.tip.close();
    this.rows = [];
    const j = jobOf(s);
    const rows = this.pool === "job" && j
      ? [this.row(CREDIT, el("span", "", CREDIT)), ...slotSkills(s).map((id, i) => {
          const slot = j.slots[i];
          return this.row(id, typeof slot === "string" ? el("span", "", slot) : this.choice(slot.label, id, choices(s, i), `${i}`,
            (next) => { setPick(this.state(), i, next); this.changed(); }));
        })]
      : [...interestSkills(s).map((id) => this.row(id, el("span", "", id))), this.adder(s)];
    this.list.replaceChildren(...rows);
    if (focus) this.list.querySelector<HTMLElement>(`[data-slot="${focus}"]`)?.focus();
  }

  /** A select that turns into a text field for "something else". */
  private choice(label: string, value: string | null, groups: { family: string | null; ids: string[] }[], slot: string, pick: (id: string) => void) {
    const box = el("span", "choice"), select = el("select");
    select.dataset.slot = slot; select.ariaLabel = label;
    select.append(new Option(label, "", true, !value));
    select.options[0].disabled = true;
    for (const g of groups) {
      const options = g.ids.map((id) => new Option(id, id, false, id === value));
      if (g.family && FAMILIES[g.family].open) options.push(new Option(`${g.family}: something else`, NEW + g.family));
      if (g.family && groups.length > 1) { const og = el("optgroup"); og.label = g.family; og.append(...options); select.append(og); }
      else select.append(...options);
    }
    select.classList.toggle("open", !value);
    select.onchange = () => {
      if (!select.value.startsWith(NEW)) return pick(select.value);
      const family = select.value.slice(1), input = el("input");
      Object.assign(input, { type: "text", placeholder: `${family}: name it`, maxLength: 30, autocomplete: "off" });
      input.ariaLabel = `${family} speciality`; input.dataset.slot = slot;
      let done = false;
      const finish = (keep: boolean) => {
        if (done) return;
        done = true;
        const id = keep ? addSpeciality(this.state(), family, input.value) : null;
        if (id) pick(id); else { this.built = ""; this.render(); }
      };
      input.onkeydown = (e) => { if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); };
      input.onblur = () => finish(true);
      box.replaceChildren(input); input.focus();
    };
    box.append(select);
    return box;
  }

  private adder(s: State) {
    const row = el("div", "skill adder"), listed = new Set(interestSkills(s));
    row.append(this.choice("Add a speciality", null,
      Object.keys(FAMILIES).map((family) => ({ family, ids: specialities(s, family).filter((id) => !listed.has(id)) })), "add",
      (id) => { const now = this.state(); if (!now.extra.includes(id)) now.extra.push(id); this.changed(); }));
    return row;
  }

  private row(id: string | null, name: HTMLElement) {
    const pool = this.pool, row = el("div", "skill"), what = el("div", "skill-name"), base = el("small");
    what.append(name, base);
    const less = button("step less", "−", `Fewer points in ${id ?? "this skill"}`), more = button("step more", "+", `More points in ${id ?? "this skill"}`);
    const input = el("input"), total = button("total", "");
    Object.assign(input, { type: "text", inputMode: "numeric", maxLength: 3, autocomplete: "off" });
    input.ariaLabel = `Points in ${id ?? "this skill"}`;
    const set = (n: number) => { if (id) { setPoints(this.state(), pool, id, n); this.changed(); } };
    const now = () => (id ? this.state().points[pool][id] ?? 0 : 0);
    holdable(less, () => set(now() - 5)); holdable(more, () => set(now() + 5));
    input.onfocus = () => input.select();
    input.onchange = () => { set(parseInt(input.value, 10)); input.value = `${now()}`; };
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    if (id) this.tip.attach(total, (): Explanation | null => explainSkill(this.state(), id));
    const update = () => {
      const s = this.state(), n = now(), left = poolLeft(s, pool);
      if (document.activeElement !== input || input.value === "") input.value = `${n}`; else if (parseInt(input.value, 10) !== n) input.value = `${n}`;
      input.classList.toggle("zero", !n);
      const [low, high] = jobOf(s)?.credit ?? [0, 0];
      less.disabled = !n; input.disabled = !id;
      more.disabled = !id || left <= 0 || (id === CREDIT && n >= high);
      total.textContent = id ? `${skillTotal(s, id)}` : ""; total.disabled = !id;
      if (id) total.ariaLabel = `${id} ${skillTotal(s, id)}`;
      const short = id === CREDIT && n < low;
      base.textContent = id === CREDIT ? (short ? `Needs at least ${low}` : `${low} to ${high}`) : id ? `Base ${baseOf(s, id)}` : "";
      base.classList.toggle("due", short);
      row.classList.toggle("raised", n > 0);
    };
    this.rows.push({ id, update });
    row.append(what, less, input, more, total);
    return row;
  }
}
