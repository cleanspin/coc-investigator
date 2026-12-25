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
  await page.screenshot({ path: `${out}/${c.name}-end.png` });
  for (const [i, sel] of [".cell:nth-child(6)", ".box:nth-child(5)"].entries()) {
    const target = await page.$(sel);
    if (c.w < 800) await target.tap(); else await target.hover();
    await wait(300);
    await page.screenshot({ path: `${out}/${c.name}-tip${i}.png` });
  }
  await page.keyboard.press("Escape");
  await page.$eval("#occupation", (e) => { e.value = "Professor"; e.dispatchEvent(new Event("change")); });
  for (const n of [1, 2, 3]) for (let i = 0; i < 6; i++) await page.$eval(`.skill:nth-child(${n}) .step.more`, (b) => b.click());
  await page.$eval("#skills", (e) => e.scrollIntoView());
  await wait(200); await page.screenshot({ path: `${out}/${c.name}-skills.png` });
  await page.$eval(".tab:nth-child(2)", (b) => b.click());
  await wait(200); await page.screenshot({ path: `${out}/${c.name}-interest.png` });
  await page.$eval("#save", (b) => b.click()); await page.type("#name", "Ada Whateley");
  await page.$eval("#open", (b) => b.click());
  await wait(200); await page.screenshot({ path: `${out}/${c.name}-open.png` });
  const info = await page.evaluate(() => ({ state: localStorage.investigator, live: document.querySelector("#live").textContent,
    overflow: document.documentElement.scrollWidth - innerWidth, page: document.documentElement.scrollHeight }));
  console.log(c.name, `${Date.now() - t0}ms`, `${n - 1} frames`, JSON.stringify(info), problems);
  await ctx.close();
}
await browser.close();
