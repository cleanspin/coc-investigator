import { ART } from "./art";
import { derived, finalValue, minus, type Characteristic, type State } from "./rules";
import { CREDIT, CUSTOM, DODGE, jobOf, skillTotal } from "./skills";
import { skillRows, wealth, type SkillRow } from "./sheet";

/** Draws the investigator sheet as two A4 pages, laid out like the game's own 1920s sheet. */
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (v: number | string | null) => (v === null ? "" : typeof v === "number" ? minus(v) : esc(v));

const boxes = (cells: (number | string | null)[], heads: string[] = []) =>
  `<span class="p-boxes">${cells.map((c, i) => `<span>${heads[i] ? `<i>${heads[i]}</i>` : ""}<b>${show(c)}</b></span>`).join("")}</span>`;
const RHE = ["Regular", "Hard", "Extreme"];
const three = (v: number | null) => (v === null ? [null, null, null] : [v, Math.floor(v / 2), Math.floor(v / 5)]);
const field = (label: string, value = "") => `<div class="p-field"><span>${label}</span><b>${esc(value)}</b></div>`;
const lines = (n: number) => "<div class='p-line'></div>".repeat(n);
const tick = `<span class="p-tick"></span>`;

function skill(r: SkillRow, head: boolean) {
  const long = r.name.length > 21 ? " long" : "";
  const name = r.caption || !r.name
    ? `<span class="p-write"><u>${esc(r.name)}</u>${r.base ? `<em>${r.base}</em>` : ""}${r.caption ? `<small>${esc(r.caption)}</small>` : ""}</span>`
    : `<span>${esc(r.name.replace("Electrical", "Elec.").replace("Mechanical", "Mech."))} <em>${r.base}</em></span>`;
  return `<div class="p-skill${r.raised ? " raised" : ""}${long}">${r.tick ? tick : "<span></span>"}${name}${boxes(three(r.value), head ? RHE : [])}</div>`;
}

/** A sunburst border in the manner of the period. Plain paths, so it prints sharp. */
const FRAME = (() => {
  const fan = (x: number) => `M${x} 14L${x + 12} 1L${x + 24} 14ZM${x + 12} 14V5M${x + 12} 14L${x + 7} 8M${x + 12} 14L${x + 17} 8`;
  const strip = (n: number, move: string) => `<path d="${Array.from({ length: n }, (_, i) => fan(i * 24)).join("")}" transform="${move}"/>`;
  const corner = ([x, y]: number[]) => `<g transform="translate(${x} ${y})"><path d="M0 -15L15 0L0 15L-15 0Z" fill="#c9a03a"/><path d="M-9 0Q0 -8 9 0Q0 8 -9 0Z" fill="#fff"/><circle r="2.6" fill="currentColor"/></g>`;
  return `<svg class="p-frame" viewBox="0 0 794 1122" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="0.8">
    ${strip(29, "translate(49 20)")}${strip(29, "translate(745 1102) rotate(180)")}${strip(42, "translate(20 1065) rotate(-90)")}${strip(42, "translate(774 57) rotate(90)")}
    ${[[28, 28], [766, 28], [28, 1094], [766, 1094]].map(corner).join("")}</g></svg>`;
})();

function front(s: State) {
  const d = derived(s), v = (k: Characteristic) => finalValue(s, k), rows = skillRows(s), per = Math.ceil(rows.length / 3);
  const stat = (k: Characteristic, under = "", head = false) =>
    `<div class="p-stat"><span>${k}${under ? `<small>${under}</small>` : ""}</span>${boxes(three(v(k)), head ? RHE : [])}</div>`;
  const track = (label: string, cells: (number | null)[], heads: string[]) => `<div class="p-stat p-track"><span>${label}</span>${boxes(cells, heads)}</div>`;
  const brawl = skillTotal(s, "Fighting (Brawl)"), weapon = (name: string, skill: (number | null)[], rest: string[]) =>
    `<div class="p-weapon"><u>${name}</u>${boxes(skill)}${rest.map((r) => `<u>${r}</u>`).join("")}</div>`;
  return `<article class="page">${FRAME}
    <header class="p-top">
      <div>
        <h2>1920s Era Investigator</h2>
        <div class="p-who">${field("Name", s.name.trim())}${field("Birthplace")}${field("Age", `${s.age}`)}
          ${field("Occupation", s.occupation === CUSTOM ? "" : s.occupation)}${field("Residence")}${field("Gender")}</div>
        <section class="p-stats" aria-label="Characteristics"><h3>Characteristics</h3>
          <div>${stat("STR", "", true)}${stat("CON")}${stat("DEX")}${stat("INT", "Idea")}</div>
          <div>${stat("SIZ", "", true)}${stat("POW")}${stat("APP")}${stat("EDU", "Know")}</div>
          <div>${track("Hit Points", [d.hp, null], ["Maximum", "Current"])}${track("Magic Points", [d.mp, null], ["Maximum", "Current"])}
            ${track("Luck", [finalValue(s, "LUCK"), null], ["Starting", "Current"])}${track("Sanity", [d.san, null, null], ["Starting", "Current", "Insane"])}</div>
        </section>
      </div>
      <div class="p-side"><div class="p-portrait">${s.occupation ? `<svg viewBox="0 0 512 512" aria-hidden="true">${ART[s.occupation]}</svg>` : ""}</div><p>Call of Cthulhu</p></div>
    </header>
    <div class="p-states"><span>${boxes([99])}Max Sanity</span>${["Temporary Insanity", "Indefinite Insanity", "Major Wound", "Unconscious", "Dying"].map((t) => `<span>${tick}${t}</span>`).join("")}</div>
    <section class="p-skills" aria-label="Skills"><h3>Skills</h3><div style="--rows:${per}">${rows.map((r, i) => skill(r, i % per === 0)).join("")}</div></section>
    <section class="p-combat" aria-label="Combat"><h3>Combat</h3>
      <div><div class="p-weapon p-heads">${["Weapon", "Skill", "Damage", "# of Attacks", "Range", "Ammo", "Malf."].map((h) => `<span>${h}</span>`).join("")}</div>
        ${weapon("Brawl", three(brawl), ["1D3 + DB", "1", "–", "–", "–"])}${weapon("", three(null), ["", "", "", "", ""]).repeat(3)}</div>
      <div class="p-body"><div>Move ${boxes([d.move])}</div><div>Build ${boxes([d.build])}</div>
        <div>Dodge ${boxes(three(v("DEX") === null ? null : skillTotal(s, DODGE)), RHE)}</div><div>Damage Bonus ${boxes([d.bonus])}</div></div>
    </section></article>`;
}

function back(s: State) {
  const w = jobOf(s) ? wealth(skillTotal(s, CREDIT)) : { spending: "", cash: "", assets: "" };
  const story = (t: string) => `<div class="p-story">${field(t)}${lines(3)}</div>`;
  const mate = `<div class="p-mate">${field("Char.")}${field("Player")}</div>`;
  return `<article class="page">${FRAME}
    <h2>My Story</h2><div class="p-two"><div>${lines(7)}</div><div>${lines(7)}</div></div>
    <h2>Backstory</h2><div class="p-two p-stories">${["Personal Description", "Traits", "Ideology &amp; Beliefs", "Injuries &amp; Scars", "Significant People", "Phobias &amp; Manias",
      "Meaningful Locations", "Arcane Tomes &amp; Spells", "Treasured Possessions", "Encounters with Strange Entities"].map(story).join("")}</div>
    <div class="p-two"><section><h4>Gear &amp; Possessions</h4><div class="p-two p-gear"><div>${lines(5)}</div><div>${lines(5)}</div></div></section>
      <section><h4>Wealth</h4>${field("Spending Level", w.spending)}${field("Cash", w.cash)}${field("Assets", w.assets)}${lines(2)}</section></div>
    <div class="p-two p-last"><section><h4>Fellow Investigators</h4><div class="p-mates"><div>${mate.repeat(3)}</div><svg viewBox="0 0 512 512" aria-hidden="true">${ART[CUSTOM]}</svg><div>${mate.repeat(3)}</div></div></section>
      <section class="p-rules"><h4>Quick Reference Rules</h4>
        <table><tbody><tr>${["Fumble", "Fail", "Regular", "Hard", "Extreme", "Critical"].map((t) => `<th>${t}</th>`).join("")}</tr>
        <tr>${["100, or 96+ if skill is under 50", "over skill", "skill or less", "½ skill", "⅕ skill", "01"].map((t) => `<td>${t}</td>`).join("")}</tr></tbody></table>
        <p><b>Pushing a roll:</b> say what you do differently. Never for combat or Sanity.</p>
        <p><b>Healing:</b> First Aid 1 HP, Medicine 1D3 HP.</p>
        <p><b>Major Wound:</b> one attack takes half your maximum HP or more.</p>
        <p><b>At 0 HP:</b> unconscious, or dying if you have a Major Wound.</p>
        <p><b>Dying:</b> First Aid buys time, then Medicine is needed.</p>
        <p><b>Rest:</b> 1 HP a day, or a weekly healing roll with a Major Wound.</p></section></div></article>`;
}

export const drawPaper = (s: State) => front(s) + back(s);
