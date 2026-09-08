import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(process.argv[4] ?? 1280), height: 1000 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(process.argv[2], { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: process.argv[3], fullPage: true });
console.log("saved");
await browser.close();
