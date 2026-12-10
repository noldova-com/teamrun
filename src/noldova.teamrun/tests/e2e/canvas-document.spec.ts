/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, type TestInfo } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

class StagePlace {
  public readonly fitsWhole: boolean;
  public readonly showsArtboard: boolean;
  public readonly isScrolled: boolean;

  public constructor(fitsWhole: boolean, showsArtboard: boolean, isScrolled: boolean) {
    this.fitsWhole = fitsWhole;
    this.showsArtboard = showsArtboard;
    this.isScrolled = isScrolled;
  }

  public static of(values: readonly boolean[]): StagePlace | null {
    const [fitsWhole, showsArtboard, isScrolled] = values;
    return values.length === 3 && !Object.isUndefined(fitsWhole) && !Object.isUndefined(showsArtboard) && !Object.isUndefined(isScrolled)
      ? new StagePlace(fitsWhole, showsArtboard, isScrolled) : null;
  }
}

class CanvasFrames {
  public static readonly WINDOW: string = "desktop-window://app/index.html";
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

  public static readonly LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];

  public static readonly DESIGN: string = [
    "<!doctype html><title>Checkout</title><style>",
    ":root { color-scheme: light dark; font: 16px system-ui, sans-serif; }",
    "body { margin: 0; padding: 64px; background: Canvas; color: CanvasText; }",
    "h1 { margin: 0 0 24px; font-size: 40px; } p { max-width: 560px; line-height: 1.5; opacity: 0.75; }",
    ".plans { display: flex; gap: 24px; margin-top: 40px; }",
    ".plan { flex: 1; padding: 32px; border-radius: 16px; background: color-mix(in srgb, CanvasText 6%, Canvas); }",
    ".plan strong { display: block; margin-bottom: 8px; font-size: 28px; }",
    "</style><h1>Choose a plan</h1><p>Every plan comes with unlimited canvases and a 30-day trial.</p>",
    "<div class=\"plans\"><div class=\"plan\"><strong>Starter</strong>For one person</div>",
    "<div class=\"plan\"><strong>Team</strong>For up to ten</div><div class=\"plan\"><strong>Studio</strong>For everyone</div></div>"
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

  public static async showCanvasAsync(app: TeamRunApp, html: string): Promise<Page> {
    const page = await app.openChatAsync();
    const folder = path.join(app.work, "site");
    mkdirSync(folder);
    writeFileSync(path.join(folder, "artboard.html"), html);
    const opened = app.run(["teamrun", "open-folder", folder, "--json"]);
    const projectId = /"id":"([0-9a-f-]{36})"/.exec(opened)?.[1];
    expect(projectId, opened).toBeDefined();
    const created = app.run(["teamrun", "new-chat", String(projectId), "--title", "Onboarding", "--json"]);
    const chatId = /"id":"([0-9a-f-]{36})"/.exec(created)?.[1];
    expect(chatId, created).toBeDefined();
    await page.getByRole("treeitem", { name: /Onboarding/ }).first().click({ timeout: 60_000 });
    const panel = page.getByRole("tabpanel", { name: "Onboarding", exact: true });
    await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    await app.submitAsync(`${CodexDouble.CANVAS_PREFIX}artboard.html`);
    await expect(page.getByRole("tab", { name: CodexDouble.CANVAS_TITLE, exact: true })).toBeVisible({ timeout: 60_000 });
    return page;
  }

  public static async chooseAsync(page: Page, item: string): Promise<void> {
    await page.locator("nol-teamrun-canvas-document button[data-action=\"zoom\"]").click();
    await page.locator("button[nol-menu-item]", { hasText: item }).click();
  }

  public static async placeOfAsync(app: TeamRunApp, index: number): Promise<StagePlace | null> {
    const values = await app.electronApp.evaluate(({ webContents }, [stage, at]) => Promise.all(webContents.getAllWebContents()
      .filter(t => new RegExp(String(stage), "u").test(t.getURL()) && !t.isLoading())
      .map(async t => {
        const place: readonly boolean[] = await t.executeJavaScript(`(() => {
        const root = document.documentElement;
        const box = document.querySelectorAll("figure")[${String(at)}].getBoundingClientRect();
        return [root.scrollWidth <= innerWidth + 1 && root.scrollHeight <= innerHeight + 1, box.left >= 0 && box.top >= 0
          && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1, scrollX > 0];
        })()`);
        return place;
      })).then(t => t.flat()), [CanvasFrames.STAGE, index]);
    return StagePlace.of(values);
  }

  public static async attachAsync(app: TeamRunApp, testInfo: TestInfo, look: string): Promise<void> {
    const shots = await app.electronApp.evaluate(async ({ BrowserWindow, webContents }, [window, stage]) => {
      await Promise.all(webContents.getAllWebContents().filter(t => new RegExp(String(stage), "u").test(t.getURL())).map(t => t.capturePage()));
      return Promise.all(BrowserWindow.getAllWindows()
        .filter(t => t.webContents.getURL() === window)
        .map(async t => (await t.capturePage()).toPNG().toString("base64")));
    }, [CanvasFrames.WINDOW, CanvasFrames.STAGE]);
    expect(shots).toHaveLength(1);
    for (const shot of shots)
      await testInfo.attach(`canvas-tab-${look}`, { body: Buffer.from(shot, "base64"), contentType: "image/png" });
  }
}

test("a canvas a teammate makes opens as its own tab with its artboards side by side on its stage, and each artboard runs at an opaque origin "
  + "that can't read or move the stage or another artboard", async ({ app }, testInfo) => {
  const page = await CanvasFrames.showCanvasAsync(app, CanvasFrames.PROBE);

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

test("the canvas tab fits its whole stage to the tab and focuses an artboard so all of it shows, scrolled into place, in light and dark",
  async ({ app }, testInfo) => {
    const page = await CanvasFrames.showCanvasAsync(app, CanvasFrames.DESIGN);
    await expect.poll(() => CanvasFrames.placeOfAsync(app, 1), TeamRunApp.pollOf(60_000)).toEqual(new StagePlace(false, false, false));

    for (const look of CanvasFrames.LOOKS) {
      await page.emulateMedia({ colorScheme: look });
      if (look === "dark")
        await CanvasFrames.darkenStageAsync(app);
      await CanvasFrames.chooseAsync(page, "Fit the canvas");
      await expect.poll(() => CanvasFrames.placeOfAsync(app, 1), TeamRunApp.pollOf(30_000)).toEqual(new StagePlace(true, true, false));
      await CanvasFrames.attachAsync(app, testInfo, `fit-${look}`);
      await CanvasFrames.chooseAsync(page, CodexDouble.SECOND_ARTBOARD);
      await expect.poll(() => CanvasFrames.placeOfAsync(app, 1), TeamRunApp.pollOf(30_000)).toEqual(new StagePlace(false, true, true));
      await CanvasFrames.attachAsync(app, testInfo, `focus-${look}`);
      expect(await CanvasFrames.placeOfAsync(app, 1)).toEqual(new StagePlace(false, true, true));
    }
  });
