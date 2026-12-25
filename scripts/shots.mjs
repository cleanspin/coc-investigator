// Drives the built app in headless Chrome: node scripts/shots.mjs <url> <output folder> [case]
import puppeteer from "puppeteer-core";
const [url, out, only] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome-stable", headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const cases = [
  { name: "phone", w: 390, h: 844, age: 28 }, { name: "desktop", w: 1366, h: 820, age: 67 },
  { name: "phone-dark", w: 390, h: 844, age: 45, dark: true }, { name: "small-teen", w: 340, h: 640, age: 17 },
];
for (const c of cases.filter((c) => !only || c.name === only)) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage();
  const problems = [];
  page.on("console", (m) => { if (["error", "warn"].includes(m.type())) problems.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => problems.push(`${e}`));
  await page.setViewport({ width: c.w, height: c.h, deviceScaleFactor: 1, hasTouch: c.w < 800 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: c.dark ? "dark" : "light" }]);
  await page.evaluateOnNewDocument((age) => { localStorage.investigator ??= JSON.stringify({ age }); }, c.age);
  await page.goto(url, { waitUntil: "networkidle0" });
  await wait(1200);
  await page.screenshot({ path: `${out}/${c.name}-0.png` });
  const t0 = Date.now();
  await page.click("#roll");
  let n = 1, idle = 0;
  while (Date.now() - t0 < 14000) {
    const busy = await page.$eval("#roll", (b) => b.textContent === "Skip");
    if (!busy && ++idle) break;
    await page.screenshot({ path: `${out}/${c.name}-${n++}.png` });
  }
  await page.$$eval(".taker:not([hidden]) .step:first-child", (all) => all[0]?.click()); // no harm when age takes nothing
  await page.$eval("#age", (e) => e.scrollIntoView({ block: "center" })); await wait(200);
  await page.screenshot({ path: `${out}/${c.name}-age.png` });
  await page.evaluate(() => scrollTo(0, 0)); await wait(200);
  await page.screenshot({ path: `${out}/${c.name}-end.png` });
  for (const [i, sel] of [".cell:nth-child(6)", ".box:nth-child(5)"].entries()) {
    const target = await page.$(sel);
    await target.evaluate((e) => e.scrollIntoView({ block: "center" })); await wait(200); // clear of the fixed bar
    if (c.w < 800) await target.tap(); else await target.hover();
    await wait(300);
    await page.screenshot({ path: `${out}/${c.name}-tip${i}.png` });
  }
  await page.keyboard.press("Escape");
  const press = (sel) => page.$eval(sel, (e) => e.click());
  const snap = async (n) => { await wait(200); await page.screenshot({ path: `${out}/${c.name}-${n}.png` }); };
  await press('.tab[data-tab=pick]'); await snap("jobs");
  await press('[data-job="Private Investigator"]');
  for (const id of ["Credit Rating", "Law", "Disguise"]) for (let i = 0; i < 4; i++) await press(`[data-skill="${id}"] .more`);
  await snap("skills");
  await press('[data-skill="Law"] .about'); await snap("about"); await page.keyboard.press("Escape");
  await press('[data-slot="7"]'); await snap("any");
  await press(".picker-foot button"); await press(".tab[data-tab=own]");
  await press('[data-slot="Science"]'); await press('[data-id="Science (Biology)"]'); await snap("science");
  await press(".picker-foot button"); await page.$eval('[data-slot="Science"]', (e) => e.scrollIntoView({ block: "center" })); await snap("interest");
  await page.$eval("#save", (b) => b.click()); await page.type("#name", "Ada Whateley");
  await page.$eval("#open", (b) => b.click());
  await wait(200); await page.screenshot({ path: `${out}/${c.name}-open.png` });
  await page.keyboard.press("Escape"); await wait(100);
  await page.click("#more"); await snap("menu"); await page.click("#full"); await snap("paper");
  await page.pdf({ path: `${out}/${c.name}.pdf`, preferCSSPageSize: true });
  if (c.w < 800) { await page.click("#paper-zoom"); await snap("zoomed"); }
  const info = await page.evaluate(() => ({ state: localStorage.investigator, live: document.querySelector("#live").textContent,
    overflow: document.documentElement.scrollWidth - innerWidth, page: document.documentElement.scrollHeight }));
  console.log(c.name, `${Date.now() - t0}ms`, `${n - 1} frames`, JSON.stringify(info), problems);
  await ctx.close();
}
await browser.close();
