/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, type TestInfo } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

class CanvasFrames {
  public static readonly STAGE: string = "^http://127\\.0\\.0\\.1:\\d+/canvases/[0-9a-f-]+\\?";
  public static readonly ARTBOARD: string = "^http://127\\.0\\.0\\.1:\\d+/pages/[0-9a-f-]+\\?";

  public static readonly PROBE: string = [
    "<!doctype html><title>Probe</title><pre id=\"out\"></pre><script>",
    "const attempt = run => { try { run(); return 'allowed'; } catch { return 'refused'; } };",
    "const probe = () => {",
    "  const others = Array.from({ length: parent.frames.length }, (_, i) => parent.frames[i]).filter(t => t !== window);",
    "  if (others.length === 0) { setTimeout(probe, 100); return; }",
    "  const seen = {",
    "    origin: self.origin,",
    "    stageDocument: attempt(() => parent.document.title),",
    "    topDocument: attempt(() => top.document.title),",
    "    stageAddress: attempt(() => parent.location.href),",
    "    stageStorage: attempt(() => parent.localStorage.length),",
    "    otherArtboardDocument: attempt(() => others[0].document.title),",
    "    otherArtboardAddress: attempt(() => others[0].location.href),",
    "    otherArtboardStorage: attempt(() => others[0].localStorage.length)",
    "  };",
    "  attempt(() => { others[0].location.href = 'about:blank#reached'; });",
    "  attempt(() => { parent.location.href = 'about:blank#reached'; });",
    "  document.getElementById('out').textContent = JSON.stringify(seen);",
    "};",
    "probe();",
    "</script>"
  ].join("\n");

  public static readonly REFUSED: string = JSON.stringify({
    origin: "null",
    stageDocument: "refused",
    topDocument: "refused",
    stageAddress: "refused",
    stageStorage: "refused",
    otherArtboardDocument: "refused",
    otherArtboardAddress: "refused",
    otherArtboardStorage: "refused"
  });

  public static async seenAsync(app: TeamRunApp): Promise<readonly string[]> {
    return app.electronApp.evaluate(({ webContents }, stage) => Promise.all(webContents.getAllWebContents()
      .filter(t => new RegExp(stage, "u").test(t.getURL()) && !t.isLoading())
      .flatMap(t => t.mainFrame.framesInSubtree.filter(f => f !== t.mainFrame))
      .map(async f => String(await f.executeJavaScript("document.title === 'Probe' ? document.getElementById('out').textContent : ''")))), CanvasFrames.STAGE);
  }

  public static async addressesAsync(app: TeamRunApp): Promise<readonly string[]> {
    return app.electronApp.evaluate(({ webContents }, stage) => webContents.getAllWebContents()
      .filter(t => new RegExp(stage, "u").test(t.getURL()) || t.getURL().includes("#reached"))
      .flatMap(t => t.mainFrame.framesInSubtree.map(f => f.url)), CanvasFrames.STAGE);
  }

  public static async darkenStageAsync(app: TeamRunApp): Promise<void> {
    await app.electronApp.evaluate(({ webContents }, stage) => Promise.all(webContents.getAllWebContents()
      .filter(t => new RegExp(stage, "u").test(t.getURL()))
      .map(async t => {
        if (!t.debugger.isAttached())
          t.debugger.attach("1.3");
        await t.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
      })), CanvasFrames.STAGE);
  }

  public static async attachAsync(app: TeamRunApp, testInfo: TestInfo, look: string): Promise<void> {
    await testInfo.attach(`canvas-tab-${look}`, { body: await app.page.screenshot(), contentType: "image/png" });
  }
}

test("a canvas a teammate makes opens as its own tab with its artboards side by side on its stage, and each artboard runs at an opaque origin "
  + "that can't read or move the stage or another artboard", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const folder = path.join(app.work, "site");
  mkdirSync(folder);
  writeFileSync(path.join(folder, "probe.html"), CanvasFrames.PROBE);
  const opened = app.run(["teamrun", "open-folder", folder, "--json"]);
  const projectId = /"id":"([0-9a-f-]{36})"/.exec(opened)?.[1];
  expect(projectId, opened).toBeDefined();
  const created = app.run(["teamrun", "new-chat", String(projectId), "--title", "Onboarding", "--json"]);
  const chatId = /"id":"([0-9a-f-]{36})"/.exec(created)?.[1];
  expect(chatId, created).toBeDefined();
  await page.getByRole("treeitem", { name: /Onboarding/ }).first().click({ timeout: 60_000 });
  const panel = page.getByRole("tabpanel", { name: "Onboarding", exact: true });
  await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });

  await app.submitAsync(`${CodexDouble.CANVAS_PREFIX}probe.html`);

  await expect(page.getByRole("tab", { name: CodexDouble.CANVAS_TITLE, exact: true })).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => CanvasFrames.seenAsync(app), TeamRunApp.pollOf(60_000)).toEqual([CanvasFrames.REFUSED, CanvasFrames.REFUSED]);
  const addresses = await CanvasFrames.addressesAsync(app);
  expect(addresses.map(t => new RegExp(CanvasFrames.STAGE, "u").test(t) ? "stage" : new RegExp(CanvasFrames.ARTBOARD, "u").test(t) ? "artboard" : t))
    .toEqual(["stage", "artboard", "artboard"]);
  await expect(page.locator("nol-teamrun-canvas-document")).toBeVisible();
  await CanvasFrames.attachAsync(app, testInfo, "light");

  await page.emulateMedia({ colorScheme: "dark" });
  await CanvasFrames.darkenStageAsync(app);
  await CanvasFrames.attachAsync(app, testInfo, "dark");
});
