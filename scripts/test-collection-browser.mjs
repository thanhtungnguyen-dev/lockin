import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { createEmptyState } from "../src/store.ts";
import { freshRewards } from "../src/lib/collection.ts";
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ["--no-sandbox"],
});
const out = resolve(process.argv[2] ?? ".");
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const state = createEmptyState("vi");
  state.settings.language = "vi";
  state.settings.themeMode = "dark";
  state.settings.notifications = false;
  state.rewards = {
    ...freshRewards(),
    gems: 480,
    xp: 2520,
    chests: 5,
    pity: 4,
  };
  await page.addInitScript((s) => {
    if (!localStorage.getItem("ontap:v2"))
      localStorage.setItem("ontap:v2", JSON.stringify(s));
  }, state);
  await page.goto(process.env.LOCKIN_URL ?? "http://127.0.0.1:5199");
  await page.getByTestId("titlebar-rank-pill").click();
  await page.getByRole("button", { name: "Bộ sưu tập & cửa hàng" }).click();
  const solar = page
    .locator(".collect-grid article")
    .filter({ hasText: "Vòng lửa Solar" });
  await solar.getByRole("button").last().click();
  await solar.getByRole("button", { name: "Tháo" }).waitFor();
  await page.getByRole("button", { name: "Mở rương" }).click();
  await page.locator(".collect-reveal").waitFor();
  assert.match(
    await page.locator(".collect-reveal").innerText(),
    /Sử thi|Huyền thoại/,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(out, "LockIn-Collection.png") });
  const download = page.waitForEvent("download", { timeout: 8000 });
  await page.getByRole("button", { name: "Study Passport PNG" }).click();
  const png = await download;
  assert.equal(await png.failure(), null);
  await png.saveAs(resolve(out, "LockIn-Study-Passport.png"));
  await page.waitForTimeout(400);
  await page.reload();
  await page.getByTestId("titlebar-rank-pill").click();
  await page.getByRole("button", { name: "Bộ sưu tập & cửa hàng" }).click();
  await solar.getByRole("button", { name: "Tháo" }).waitFor();
  assert.match(await page.locator(".collect-chest strong").innerText(), /4/);
  assert.deepEqual(errors, []);
  console.log(
    "Browser passed purchase, equip, Epic+ guarantee, persistence and passport PNG export.",
  );
} finally {
  await browser.close();
}
