// Functional checks against a running copy: node scripts/behaviour.mjs <url>
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
const url = process.argv[2];
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome-stable", headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${e}`));
  await page.setViewport({ width: 390, height: 844, hasTouch: true });
  const state = () => page.evaluate(() => JSON.parse(localStorage.investigator ?? "{}"));
  const idle = () => page.waitForFunction(() => document.querySelector("#roll").textContent === "Roll investigator", { timeout: 15000 });
  const setAge = async (n) => {
    await page.$eval(".tape", (e, n) => { e.dispatchEvent(new Event("touchstart")); e.scrollLeft = (n - 15) * 12; }, n);
    await page.waitForFunction((n) => document.querySelector("#age-out").textContent === `${n}`, {}, n);
    await new Promise((r) => setTimeout(r, 300)); // let it settle
  };
  const text = (sel) => page.$eval(sel, (e) => e.textContent);
  await page.goto(url, { waitUntil: "networkidle0" });
  await setAge(55);

  await page.click("#roll");
  await page.waitForSelector("#tray.live");
  await page.mouse.click(200, 300); // tap the table to skip
  await idle();
  const a = await state();
  assert.equal(Object.keys(a.rolls).length, 9); assert.equal(a.checks.length, 3);
  console.log("ok skip keeps every result");

  assert.match(await text("#taking-left"), /10 points/);
  const take = (key, which) => page.$eval(`[data-key=${key}] .step:${which}-child`, (b) => b.click());
  await take("STR", "first"); await take("STR", "first");
  assert.equal((await state()).taken.STR, 10); assert.match(await text("#taking-left"), /All/);
  await take("DEX", "first"); assert.equal((await state()).taken.DEX ?? 0, 0);
  await take("STR", "last"); await take("DEX", "first");
  assert.deepEqual((await state()).taken, { STR: 5, DEX: 5 });
  console.log("ok deductions cannot exceed the age total");

  await page.click(".cell:nth-child(3)"); await page.waitForSelector("#tip.pinned");
  assert.deepEqual((await state()).rolls, a.rolls);
  await page.click("#tip button"); await page.waitForSelector("#tray.live"); await idle();
  const b = await state();
  assert.deepEqual(b.rolls.STR, a.rolls.STR); assert.equal(b.checks.length, 3);
  console.log("ok a click explains, Reroll rolls just that value");

  // The fixed action bar can cover a target that is technically in the viewport.
  const centre = async (sel) => {
    await page.$eval(sel, (e) => { if (!e.closest("#tip")) e.scrollIntoView({ block: "center" }); });
    await new Promise((r) => setTimeout(r, 150));
  };
  const amounts = () => page.$$eval("#tip li b", (all) => all.map((b) => b.textContent));
  await page.mouse.move(5, 5); await page.hover(".cell:nth-child(6)"); await page.waitForSelector("#tip:not([hidden])");
  assert.equal((await amounts()).length, 4); // the roll and three EDU checks
  await centre(".box:nth-child(1)"); await page.hover(".box:nth-child(1)");
  await page.waitForFunction(() => document.querySelector(".tip-head").textContent.startsWith("Hit points"));
  assert.equal((await amounts())[2], "÷10");
  await page.mouse.move(5, 5); await page.waitForSelector("#tip[hidden]");
  console.log("ok hover explains a value");

  const still = await state();
  const tap = async (sel) => { await centre(sel); await (await page.$(sel)).tap(); };
  await tap(".cell:nth-child(1)");
  await page.waitForSelector("#tip.pinned:not([hidden])");
  assert.deepEqual(await state(), still);
  await tap("#tip button"); await page.waitForSelector("#tray.live"); await idle();
  assert.deepEqual((await state()).rolls.DEX, still.rolls.DEX);
  await tap(".box:nth-child(2)"); await page.waitForSelector("#tip.pinned:not([hidden])");
  await page.touchscreen.tap(4, 400); await page.waitForSelector("#tip[hidden]");
  console.log("ok one tap explains without rolling, and the tip can roll again");

  await setAge(18);
  assert.equal(await text("#age-roll"), "Roll second Luck");
  await page.click("#age-roll"); await idle();
  assert.equal((await state()).luck2.length, 3);
  await setAge(30);
  assert.equal(await text("#age-roll"), "Roll 1 EDU check");
  console.log("ok age change asks for the right rolls");
  await centre("#age");
  const dial = await (await page.$("#age")).boundingBox(), mid = dial.x + dial.width / 2, y = dial.y + 12;
  await page.mouse.move(mid, y); await page.mouse.down(); await page.mouse.move(mid - 60, y, { steps: 6 }); await page.mouse.up();
  await new Promise((r) => setTimeout(r, 700)); assert.equal((await state()).age, 35);
  await page.mouse.click(mid - 36, y); await new Promise((r) => setTimeout(r, 900)); assert.equal((await state()).age, 32);
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); assert.equal((await state()).age, 30);
  await page.$eval(".tab[data-tab=own]", (e) => e.click()); await page.$eval(".tab[data-tab=rolls]", (e) => e.click());
  await new Promise((r) => setTimeout(r, 300)); assert.equal((await state()).age, 30);
  assert.equal(await page.$eval(".tape", (e) => Math.round(e.scrollLeft / 12)), 15);
  console.log("ok the age dial drags, clicks, takes keys and survives switching tabs");

  const menu = async (sel) => { await page.click("#more"); await page.waitForSelector("#menu:popover-open"); await page.click(sel); };
  const press = (sel) => page.$eval(sel, (e) => e.click());
  await press("#age-roll"); await idle(); await press('.tab[data-tab=pick]');
  assert.equal(await page.$$eval(".job-card", (all) => all.length), 31);
  await centre('[data-job="Professor"]'); await tap('[data-job="Professor"]');
  const edu = Number(await text(".cell:nth-child(6) .value"));
  assert.match(await text(".tab-intro"), new RegExp(`EDU ${edu} ×4`));
  assert.equal(await text('[data-skill="Credit Rating"] .total'), "20"); // the minimum, already spent
  await press('[data-skill="Library Use"] .more'); // starts at 20
  assert.equal(await text('[data-skill="Library Use"] .total'), "25");
  await press('[data-slot="4"]'); await tap('.picker [data-id="Occult"]');
  await page.$eval('[data-skill="Occult"] input', (e) => { e.value = "37"; e.dispatchEvent(new Event("change")); });
  assert.deepEqual((await state()).points.job, { "Credit Rating": 20, "Library Use": 5, Occult: 37 });
  assert.equal(await text(".tab[data-tab=job] b"), `${edu * 4 - 62} left`);
  await tap('[data-skill="Occult"] .about'); await page.waitForSelector("#tip.pinned:not([hidden])");
  assert.match(await text(".tip-about"), /folklore/); assert.deepEqual(await amounts(), ["5", "+37"]);
  assert.equal(await text("#tip button"), "Choose another"); await page.keyboard.press("Escape");
  await press('[data-slot="5"]');
  await page.type('[data-other="Science"]', "alchemy"); await page.keyboard.press("Enter");
  await page.waitForSelector(".picker:not([open])");
  assert.equal((await state()).picks[5], "Science (Alchemy)");
  await press(".tab[data-tab=own]"); await press('[data-slot="Language"]');
  await press('.picker [data-id="Language (Latin)"]'); await press('.picker [data-id="Language (Greek)"]');
  await press('.picker [data-id="Language (Greek)"]'); await press(".picker-foot button"); // Greek changed its mind
  assert.equal(await page.$('[data-skill="Language (Greek)"]'), null);
  await press('[data-skill="Language (Latin)"] .more');
  assert.deepEqual((await state()).points.own, { "Language (Latin)": 5 });
  await press(".tab[data-tab=pick]"); await press(".tab[data-tab=job]");
  assert.equal((await state()).points.job.Occult, 37);
  console.log("ok occupation after rolling, both pools, chosen and typed skills");

  assert.equal(await page.$eval("#roll", (e) => e.checkVisibility()), false); // no rolling while spending
  await press(".tab[data-tab=rolls]");
  await page.click("#roll"); await page.waitForSelector("#unsaved[open]");
  await page.click('#unsaved button[value=""]');
  await menu("#save"); await page.waitForSelector("#toast:not([hidden])"); await page.type("#name", "Ada");
  assert.equal(await text("#save"), "Saved");
  const kept = await state();
  await page.click("#roll"); await page.waitForSelector("#tray.live"); await page.mouse.click(200, 300); await idle();
  const next = await state();
  assert.equal(next.id, null); assert.equal(next.name, ""); assert.notDeepEqual(next.rolls, kept.rolls);
  // An occupation picked on a fresh sheet has its minimum too, and rolling over just that asks nothing.
  await press('.tab[data-tab=pick]'); await press('[data-job="Lawyer"]'); await press('.tab[data-tab=rolls]');
  await page.click("#roll"); await page.waitForSelector("#tray.live"); await page.mouse.click(200, 300); await idle();
  assert.deepEqual((await state()).points.job, { "Credit Rating": 30 });
  await menu("#open"); await page.click("#roster .pick");
  assert.deepEqual(await state(), kept);
  await menu("#open"); await page.click("#roster .minor"); await page.click("#roster .minor");
  await page.waitForSelector("#saved:not([open])");
  assert.equal(await page.evaluate(() => localStorage.investigators), "[]");
  assert.deepEqual((await state()).rolls, kept.rolls);
  await menu("#save");
  console.log("ok save, roll another, open, delete");

  await menu("#full"); await page.waitForSelector("#paper:not([hidden])");
  const row = (name) => page.$$eval(".p-skill", (all, name) => [...all.find((r) => r.textContent.includes(name)).querySelectorAll("b")].map((b) => b.textContent), name);
  assert.deepEqual(await row("Occult"), ["42", "21", "8"]); assert.deepEqual(await row("Latin"), ["6", "3", "1"]);
  assert.equal(await text(".p-who b"), "Ada"); assert.match(await text("#paper-note"), /job points left/);
  const pdf = Buffer.from(await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g).length, 2);
  await page.click("#paper-zoom"); assert.equal(await text("#paper-zoom"), "Whole page");
  await page.goBack(); await page.waitForSelector("main:not([hidden])");
  assert.equal(await page.$eval("#paper", (e) => e.hidden), true);
  console.log("ok full sheet shows the numbers, prints two pages, back leaves it");

  await page.waitForFunction(() => navigator.serviceWorker.ready.then((r) => !!r.active));
  await page.reload({ waitUntil: "networkidle0" });
  await page.setOfflineMode(true);
  const before = await state();
  await page.reload({ waitUntil: "load" });
  assert.deepEqual(await state(), before);
  await page.click("#roll"); await page.waitForSelector("#tray.live", { timeout: 8000 }); await idle();
  assert.notDeepEqual((await state()).rolls, before.rolls);
  console.log("ok reload and 3D roll while offline");
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
