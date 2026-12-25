import { ART, ART_BY } from "./art";
import { JOB_GROUPS } from "./jobs";
import { complete } from "./roster";
import { finalValue, type Explanation, type State } from "./rules";
import {
  addSpeciality, baseOf, choices, CREDIT, CUSTOM, dropSpeciality, explainPool, explainSkill, FAMILIES, FORMULAS, formulaText, interestSkills,
  jobNamed, jobOf, poolLeft, poolTotal, setOccupation, setPick, setPoints, skillsText, skillTotal, slotSkills, specialities, type Pool,
} from "./skills";
import type { Tip } from "./tip";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") =>
  Object.assign(document.createElement(tag), { className, textContent: text });
const button = (className: string, text: string, label?: string) => {
  const b = el("button", className, text);
  b.type = "button";
  if (label) b.ariaLabel = label;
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

/** How each split skill is explained where it is chosen. */
const SPLIT: Record<string, { each: string; eg: string }> = {
  "Art/Craft": { each: "art or trade", eg: "Photography, Acting" }, Fighting: { each: "kind of weapon", eg: "Sword, Axe" },
  Firearms: { each: "kind of gun", eg: "Bow, Submachine Gun" }, Language: { each: "language", eg: "Latin, French" },
  Pilot: { each: "kind of craft", eg: "Aircraft, Boat" }, Science: { each: "field", eg: "Biology, Chemistry" },
  Survival: { each: "terrain", eg: "Desert, Arctic" },
};
const splitText = (family: string) => `${family} is split up: each ${SPLIT[family].each} is a skill of its own, with its own points.`;

type Tab = "rolls" | "pick" | Pool;
const TABS = { rolls: "Rolls", pick: "Occupation", job: "Job skills", own: "Interests" } as const;
const tabNames = Object.keys(TABS) as Tab[];
/** The occupation's drawing. Decorative: its name is always beside it. */
function drawing(job: string) {
  const box = el("span", "art");
  box.ariaHidden = "true";
  box.innerHTML = `<svg viewBox="0 0 512 512">${ART[job]}</svg>`;
  return box;
}
interface PickerOptions {
  title: string; intro: string; groups: { family: string | null; ids: string[] }[];
  chosen: (id: string) => boolean; pick: (id: string) => void; stay: boolean;
}

export class SkillsView {
  private tab: Tab = "rolls";
  private built = "";
  private rows: (() => void)[] = [];
  private tabs = Object.fromEntries(tabNames.map((t) => [t, button("tab", "")])) as Record<Tab, HTMLButtonElement>;
  private head = el("div", "tab-head");
  private intro = el("p", "tab-intro");
  private formulas = el("div", "chips");
  private list = el("div");
  private dialog = el("dialog", "picker");

  constructor(private bar: HTMLElement, private rolls: HTMLElement, private host: HTMLElement, private state: () => State, private changed: () => void, private tip: Tip, private busy: () => boolean) {
    for (const tab of tabNames) {
      const t = this.tabs[tab];
      t.dataset.tab = tab;
      t.setAttribute("role", "tab");
      t.onclick = () => this.go(tab);
      if (tab === "job" || tab === "own") tip.hover(t, () => (this.ready() ? explainPool(state(), tab) : null));
      bar.append(t);
    }
    for (const f of FORMULAS) {
      const b = button("chip", f ? `EDU×2 + ${f}×2` : "EDU×4");
      b.onclick = () => { state().formula = f; changed(); };
      this.formulas.append(b);
    }
    host.append(this.head, this.formulas, this.list);
    document.body.append(this.dialog);
  }

  private ready() { return complete(this.state()) && !this.busy(); }

  go(tab: Tab) {
    if (this.busy()) return; // dice are flying to slots on the rolls tab
    this.tab = tab;
    this.tip.close();
    this.render();
    // Tabs differ a lot in length; start each from its top, with the tab bar in place.
    const top = this.bar.previousElementSibling!.getBoundingClientRect().bottom + scrollY;
    if (scrollY > top) scrollTo(0, top);
  }

  render() {
    const s = this.state(), j = jobOf(s), ready = this.ready();
    for (const tab of tabNames) {
      const t = this.tabs[tab], left = tab === "job" || tab === "own" ? poolLeft(s, tab) : 0;
      const value = tab === "rolls" ? `Age ${s.age}` : tab === "pick" ? (s.occupation === CUSTOM ? "Your own" : s.occupation || "Choose")
        : !ready ? "Roll first" : tab === "job" && !j ? "None yet" : left < 0 ? `${-left} too many` : `${left} left`;
      t.replaceChildren(el("span", "", TABS[tab]), el("b", left < 0 && ready ? "over" : "", value));
      t.ariaSelected = `${this.tab === tab}`;
    }

    const tab = this.tab;
    document.body.dataset.tab = tab;
    this.rolls.hidden = tab !== "rolls"; this.host.hidden = tab === "rolls";
    if (tab === "rolls") return;
    const words = el("div");
    if (tab === "job" && j) words.append(el("h2", "", s.occupation === CUSTOM ? "Your own occupation" : s.occupation));
    words.append(this.intro);
    this.head.replaceChildren(...(tab === "job" && j ? [drawing(s.occupation)] : []), words);
    this.formulas.hidden = !(tab === "job" && s.occupation === CUSTOM);
    [...this.formulas.children].forEach((b, i) => { b.ariaPressed = `${FORMULAS[i] === s.formula}`; });
    const shown = ready ? s : { ...s, rolls: {} };
    this.intro.textContent = tab === "pick" ? `What your investigator does for a living. It decides which skills they're trained in and how many points they get${ready ? "; the number is what your rolls would give" : ""}.`
      : tab === "own" ? `Points for hobbies and life experience${ready ? `: INT ${finalValue(s, "INT")} ×2` : ", from INT ×2"}. Spend them on any skill, your job's included.`
      : j ? `Points for what the job taught you: ${formulaText(shown)}. Only for the skills below.`
      : "Your job decides these skills. Choose an occupation first.";

    // Before the roll there is nothing to spend, but occupations can already be browsed.
    const usable = tab === "pick" || (ready && (tab === "own" || !!j));
    this.list.hidden = !usable;
    if (!usable) { this.built = ""; return; }
    const shape = JSON.stringify(tab === "pick" ? [tab] : [tab, s.id, s.occupation, s.picks, s.extra]);
    if (shape !== this.built) { this.built = shape; this.build(); }
    for (const update of this.rows) update();
  }

  private build() {
    const slot = (document.activeElement as HTMLElement | null)?.dataset.slot;
    this.tip.close();
    this.rows = [];
    this.list.className = this.tab === "pick" ? "" : "skills";
    if (this.tab === "pick") this.list.replaceChildren(...this.jobCards());
    else this.list.replaceChildren(...(this.tab === "job" ? this.jobRows() : this.interestRows()));
    if (slot) this.list.querySelector<HTMLElement>(`[data-slot="${slot}"]`)?.focus();
  }

  // ---------- choosing an occupation ----------
  private jobCards() {
    const groups = { ...JOB_GROUPS, "None of these": { [CUSTOM]: "Your own idea. Choose any eight skills, and agree the points with your Keeper." } };
    return Object.entries(groups).map(([title, jobs]) => {
      const section = el("section", "job-group"), grid = el("div", "jobs");
      section.append(el("h3", "", title), grid);
      for (const [name, about] of Object.entries(jobs)) grid.append(this.jobCard(name, about));
      return section;
    }).concat(this.credits());
  }

  private credits() {
    const box = el("section", "credits"), link = (text: string, href: string) => Object.assign(el("a", "", text), { href, target: "_blank", rel: "noopener" });
    box.append(`Drawings by ${ART_BY.join(", ").replace(/, (\w+)$/, " and $1")}, from `, link("game-icons.net", "https://game-icons.net"), ", ",
      link("CC BY 3.0", "https://creativecommons.org/licenses/by/3.0/"), ".");
    return box;
  }

  private jobCard(name: string, about: string) {
    const card = button("job-card", ""), text = el("span", "job-text"), head = el("span", "job-head"), points = el("b");
    const job = jobNamed(this.state(), name)!;
    head.append(el("span", "job-name", name === CUSTOM ? "Something else" : name), points);
    card.dataset.job = name;
    card.append(drawing(name), text);
    text.append(head, el("span", "", about));
    if (name !== CUSTOM) text.append(el("small", "", `${skillsText(job)}. Credit Rating ${job.credit[0]} to ${job.credit[1]}.`));
    card.onclick = () => {
      if (this.state().occupation !== name) setOccupation(this.state(), name);
      this.changed();
      this.go("job");
    };
    this.rows.push(() => {
      const s = this.state(), total = this.ready() ? poolTotal({ ...s, occupation: name }, "job") : null;
      points.textContent = total === null ? "" : `${total} points`;
      card.ariaPressed = `${s.occupation === name}`;
    });
    return card;
  }

  // ---------- spending points ----------
  private jobRows() {
    const s = this.state(), j = jobOf(s)!;
    return [this.row(CREDIT, el("span", "", CREDIT)), ...slotSkills(s).map((id, i) => {
      const slot = j.slots[i];
      if (typeof slot === "string") return this.row(id, el("span", "", slot));
      const b = button(id ? "swap" : "swap open", id ?? slot.label, id ? `${id}, change` : `Choose: ${slot.label}`);
      b.dataset.slot = `${i}`;
      b.onclick = () => {
        const groups = choices(this.state(), i), only = groups.length === 1 && groups[0].family;
        this.pickFrom({ title: slot.label, groups, stay: false, chosen: (o) => o === id,
          intro: only ? splitText(only) : "Choose one to be part of your job. The number is what you start with.",
          pick: (o) => { setPick(this.state(), i, o); this.changed(); } });
      };
      return this.row(id, b);
    })];
  }

  private interestRows() {
    const rows = [...interestSkills(this.state()), ...Object.keys(FAMILIES)].sort();
    return rows.map((id) => (id in FAMILIES ? this.familyRow(id) : this.row(id, el("span", "", id))));
  }

  private familyRow(family: string) {
    const row = el("div", "skill family"), what = el("div", "skill-name"), b = button("minor", "Choose", `Choose ${family}`);
    what.append(el("span", "", family), el("small", "", `One skill per ${SPLIT[family].each}: ${SPLIT[family].eg}…`));
    b.dataset.slot = family;
    b.onclick = () => {
      const s = this.state(), fixed = new Set(interestSkills({ ...s, extra: [], points: { ...s.points, own: {} } }));
      this.pickFrom({ title: family, stay: true, intro: `${splitText(family)} Tap the ones you want in your list.`,
        groups: [{ family, ids: specialities(s, family).filter((id) => !fixed.has(id)) }],
        chosen: (id) => this.state().extra.includes(id),
        pick: (id) => {
          const now = this.state();
          if (now.extra.includes(id)) dropSpeciality(now, id); else now.extra.push(id);
          this.changed();
        } });
    };
    row.append(what, b);
    return row;
  }

  /** Skills as tappable chips. `stay` keeps it open to take several. */
  private pickFrom(o: PickerOptions) {
    const d = this.dialog, body = el("div"), title = el("h2", "", o.title);
    title.id = "picker-title"; d.setAttribute("aria-labelledby", title.id);
    const take = (id: string) => { o.pick(id); if (!o.stay) d.close(); };
    for (const g of o.groups) {
      const chips = el("div", "chips");
      if (g.family && o.groups.length > 1) body.append(el("h3", "", g.family), el("p", "", splitText(g.family)));
      const chip = (id: string) => {
        const b = button("chip", ""), short = g.family ? id.slice(g.family.length + 2, -1) : id;
        b.dataset.id = id;
        b.append(short, el("small", "", `${baseOf(this.state(), id)}`));
        b.ariaPressed = `${o.chosen(id)}`;
        b.onclick = () => { take(id); b.ariaPressed = `${o.chosen(id)}`; };
        return b;
      };
      chips.append(...g.ids.map(chip));
      body.append(chips);
      if (g.family && FAMILIES[g.family].open) {
        const family = g.family, form = el("form", "other"), input = el("input"), add = el("button", "minor", "Add");
        Object.assign(input, { type: "text", placeholder: `Another ${SPLIT[family].each}`, maxLength: 30, autocomplete: "off" });
        input.ariaLabel = `Another ${SPLIT[family].each}`; input.dataset.other = family;
        form.onsubmit = (e) => {
          e.preventDefault();
          const had = [...chips.querySelectorAll<HTMLElement>(".chip")];
          const id = addSpeciality(this.state(), family, input.value);
          if (!id) return;
          input.value = "";
          if (!o.stay) return take(id);
          this.changed();
          const same = had.find((b) => b.dataset.id === id);
          if (same) same.ariaPressed = "true"; else chips.append(chip(id));
        };
        form.append(input, add);
        body.append(form);
      }
    }
    const close = button("minor", o.stay ? "Done" : "Cancel");
    close.onclick = () => d.close();
    const foot = el("div", "picker-foot");
    foot.append(close);
    d.replaceChildren(title, el("p", "", o.intro), body, foot);
    d.showModal();
    d.scrollTop = 0;
  }

  private row(id: string | null, name: HTMLElement) {
    const pool = this.tab as Pool, row = el("div", "skill"), what = el("div", "skill-name"), base = el("small");
    what.append(name, base);
    if (!id) { // nothing to spend on until a skill is chosen
      row.classList.add("unset");
      row.append(what);
      base.textContent = "Tap to choose";
      return row;
    }
    row.dataset.skill = id;
    const less = button("step less", "−", `Fewer points in ${id}`), more = button("step more", "+", `More points in ${id}`);
    const input = el("input"), total = button("total", "");
    Object.assign(input, { type: "text", inputMode: "numeric", maxLength: 3, autocomplete: "off" });
    input.ariaLabel = `Points in ${id}`;
    const now = () => this.state().points[pool][id] ?? 0;
    const set = (n: number) => { setPoints(this.state(), pool, id, n); this.changed(); };
    holdable(less, () => set(now() - 5)); holdable(more, () => set(now() + 5));
    input.onfocus = () => input.select();
    input.onchange = () => { set(parseInt(input.value, 10)); input.value = `${now()}`; };
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    this.tip.attach(total, (): Explanation | null => explainSkill(this.state(), id));
    this.rows.push(() => {
      const s = this.state(), n = now(), [low, high] = jobOf(s)?.credit ?? [0, 0];
      input.value = `${n}`;
      input.classList.toggle("zero", !n);
      less.disabled = n <= (id === CREDIT ? low : 0);
      more.disabled = poolLeft(s, pool) <= 0 || (id === CREDIT && n >= high);
      total.textContent = `${skillTotal(s, id)}`;
      total.ariaLabel = `${id} ${skillTotal(s, id)}`;
      const short = id === CREDIT && n < low;
      base.textContent = id === CREDIT ? (short ? `How rich you are. Needs at least ${low}` : `How rich you are, ${low} to ${high}`)
        : `Starts at ${baseOf(s, id)}${name.tagName === "BUTTON" ? ", tap name to change" : ""}`;
      base.classList.toggle("due", short);
      row.classList.toggle("raised", n > 0);
    });
    row.append(what, less, input, more, total);
    return row;
  }
}
