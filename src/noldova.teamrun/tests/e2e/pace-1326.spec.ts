import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { test } from "./fixtures/teamrun-app.fixture.ts";

test("pace 1326", async ({ app }) => {
  test.setTimeout(0);
  const CHATS = Number(process.env["P_CHATS"] ?? 18), STEPS = Number(process.env["P_STEPS"] ?? 150), PACE = Number(process.env["P_PACE"] ?? 500);
  const out = path.resolve(import.meta.dirname, "..", "..", "..", "..", "_build", "h1326");
  mkdirSync(out, { recursive: true });
  const say = (text: string): void => { console.log(`PROBE ${text}`); appendFileSync(path.join(out, "log.txt"), `${new Date().toISOString()} ${text}\n`); };
  const page = await app.openChatAsync();
  const rowOf = (name: string) => page.getByRole("treeitem", { name: new RegExp(`${name}x`, "u") }).first();
  const panelOf = (name: string) => page.getByRole("tabpanel", { name: new RegExp(`^${name}x`, "u") });
  const open = async (name: string): Promise<void> => {
    const more = page.getByRole("treeitem", { name: /^Show \d+ more/u }).first();
    await expect(rowOf(name).or(more).first()).toBeVisible({ timeout: 60_000 });
    if (!await rowOf(name).isVisible()) await more.click({ timeout: 10_000 });
    await rowOf(name).dblclick({ timeout: 60_000 });
    await expect(panelOf(name).getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
  };
  const send = async (name: string, text: string): Promise<void> => {
    await open(name);
    await panelOf(name).getByRole("combobox", { name: "Message", exact: true }).fill(text);
    await panelOf(name).getByRole("button", { name: "Send", exact: true }).click({ timeout: 60_000 });
  };
  const done = (): number => existsSync(app.codexLog) ? readFileSync(app.codexLog, "utf8").split("load done").length - 1 : 0;
  const names = [...Array.from({ length: CHATS }, (_, i) => `Load ${i}`), "Idle 0"];
  for (const name of names) app.run(["teamrun", "new-chat", "--title", `${name}x`, "--json"]);
  await send("Idle 0", "load: 10 4 5");
  await expect.poll(done, { timeout: 120_000 }).toBe(1);
  await page.waitForTimeout(3_000);
  const times: Record<string, number[]> = { open: [], type: [], tab: [] };
  const closeIdle = async (): Promise<void> => { await page.locator("[role=tab]").filter({ hasText: "Idle 0x" }).first().click({ button: "middle", timeout: 60_000 }); await page.waitForTimeout(500); };
  await page.evaluate(() => {
    const kept = globalThis as unknown as { keyTimes: number[] };
    kept.keyTimes = [];
    addEventListener("keydown", t => { const at = t.timeStamp; requestAnimationFrame(() => setTimeout(() => kept.keyTimes.push(performance.now() - at))); }, true);
  });
  const look = async (): Promise<void> => {
    await closeIdle();
    let at = performance.now();
    await rowOf("Idle 0").dblclick({ timeout: 60_000 });
    await expect(panelOf("Idle 0").getByRole("heading", { name: /^Done/u }).first()).toBeVisible({ timeout: 60_000 });
    times["open"]?.push(performance.now() - at);
    const box = panelOf("Idle 0").getByRole("combobox", { name: "Message", exact: true });
    const ready = performance.now();
    const isReadOnly = (): Promise<boolean> => box.evaluate(node => (node as HTMLTextAreaElement).readOnly).catch(() => true);
    const first = await isReadOnly();
    while (performance.now() - ready < 90_000 && await isReadOnly()) await page.waitForTimeout(50);
    const value = await box.inputValue().catch(() => "gone");
    say(`look opened ${Math.round(ready - at)} readonly at first ${first}, takes text ${Math.round(performance.now() - at)} after the click, kept text ${value.length}`);
    await box.click();
    for (let i = 0; i < 10; i++) { await page.keyboard.press("a"); await page.waitForTimeout(60); }
    say(`look typed ${(await box.inputValue()).length} characters`);
    await box.fill("");
    at = performance.now();
    await page.locator("[role=tab]").filter({ hasText: "Load 3x" }).first().click({ timeout: 60_000 });
    await expect(panelOf("Load 3")).toBeVisible({ timeout: 60_000 });
    times["tab"]?.push(performance.now() - at);
    await page.locator("[role=tab]").filter({ hasText: "Idle 0x" }).first().click({ timeout: 60_000 });
  };
  const tell = async (label: string): Promise<void> => {
    times["type"] = await page.evaluate(() => { const kept = globalThis as unknown as { keyTimes: number[] }; return kept.keyTimes.splice(0); });
    say(`${label} ${Object.entries(times).map(([key, all]) => { const s = all.splice(0).sort((a, b) => a - b); return `${key} n=${s.length} median=${Math.round(s[Math.floor(s.length / 2)] ?? -1)} worst=${Math.round(s.at(-1) ?? -1)}`; }).join(" | ")}`);
  };
  for (const name of names) await open(name);
  for (let i = 0; i < 8; i++) await look();
  await tell("quiet");
  for (let i = 0; i < CHATS; i++) await send(`Load ${i}`, `load: ${STEPS} 16 ${PACE}`);
  await open("Idle 0");
  say("all started");
  const started = Date.now();
  let minute = 0;
  while (done() < CHATS + 1 && Date.now() - started < STEPS * 16 * PACE * 1.6) {
    await look().catch((error: unknown) => say(`look failed ${String(error).slice(0, 200)}`));
    await page.waitForTimeout(8_000);
    if (Date.now() - started > (minute + 2) * 60_000) { minute += 2; await tell(`minute ${minute} done=${done()}`); }
  }
  await tell(`end done=${done()} after ${Math.round((Date.now() - started) / 1000)} s`);
});
