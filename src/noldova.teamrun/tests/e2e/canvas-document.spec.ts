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

class StageDrag {
  public readonly scrolledX: number;
  public readonly scrolledY: number;
  public readonly movedX: number;
  public readonly movedY: number;
  public readonly presses: number;
  public readonly isStillPanning: boolean;
  public readonly showsGrab: boolean;
  public readonly isPanReady: boolean;
  public readonly showsGrabbing: boolean;
  public readonly furthestX: number;
  public readonly furthestY: number;

  public constructor(values: readonly number[]) {
    this.scrolledX = values[0] ?? Number.NaN;
    this.scrolledY = values[1] ?? Number.NaN;
    this.movedX = values[2] ?? Number.NaN;
    this.movedY = values[3] ?? Number.NaN;
    this.presses = values[4] ?? Number.NaN;
    this.isStillPanning = values[5] === 1;
    this.showsGrab = values[6] === 1;
    this.isPanReady = values[7] === 1;
    this.showsGrabbing = values[8] === 1;
    this.furthestX = values[9] ?? Number.NaN;
    this.furthestY = values[10] ?? Number.NaN;
  }

  public get summary(): string {
    const follows = this.movedX >= 40 && this.movedY >= 15 && this.scrolledX >= 40 && Math.abs(this.scrolledX - Math.min(this.movedX, this.furthestX)) <= 1
      && Math.abs(this.scrolledY - Math.min(this.movedY, this.furthestY)) <= 1;
    const still = this.scrolledX === 0 && this.scrolledY === 0;
    return [follows ? "follows the pointer" : still ? "stays" : "moves elsewhere", `pressed ${String(this.presses)}`,
      this.showsGrab ? "grab" : "no grab", this.isPanReady ? "space ready" : "not ready", this.showsGrabbing ? "grabbing" : "not grabbing",
      this.isStillPanning ? "still panning" : "ended"].join(", ");
  }
}

class StageDragPlan {
  public readonly target: "figcaption" | "iframe";
  public readonly button: "left" | "middle";
  public readonly pointerType: "mouse" | "pen";
  public readonly isSpaceHeld: boolean;
  public readonly expected: string;

  public constructor(target: "figcaption" | "iframe", button: "left" | "middle", pointerType: "mouse" | "pen", isSpaceHeld: boolean, expected: string) {
    this.target = target;
    this.button = button;
    this.pointerType = pointerType;
    this.isSpaceHeld = isSpaceHeld;
    this.expected = expected;
  }

  public get name(): string {
    return `${this.pointerType} ${this.button}${this.isSpaceHeld ? " with Space" : String.empty} on the ${this.target}`;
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

  public static readonly DRAGS: readonly StageDragPlan[] = [
    new StageDragPlan("figcaption", "left", "mouse", false, "follows the pointer, pressed 1, grab, not ready, grabbing, ended"),
    new StageDragPlan("figcaption", "left", "pen", false, "follows the pointer, pressed 1, grab, not ready, grabbing, ended"),
    new StageDragPlan("figcaption", "middle", "mouse", false, "follows the pointer, pressed 1, grab, not ready, grabbing, ended"),
    new StageDragPlan("iframe", "left", "mouse", true, "follows the pointer, pressed 1, grab, space ready, grabbing, ended"),
    new StageDragPlan("iframe", "left", "mouse", false, "stays, pressed 0, grab, not ready, not grabbing, ended")
  ];

  public static readonly ZOOMS: readonly string[] = ["100%", "200%"];

  public static async dragAsync(app: TeamRunApp, plan: StageDragPlan): Promise<readonly StageDrag[]> {
    const results = await app.electronApp.evaluate(async ({ webContents }, [stage, target, button, pointerType, isSpaceHeld]) => {
      const views = webContents.getAllWebContents().filter(t => new RegExp(String(stage), "u").test(t.getURL()) && !t.isLoading());
      const found: number[][] = [];
      for (const view of views) {
        if (!view.debugger.isAttached())
          view.debugger.attach("1.3");
        const input = view.debugger;
        const buttons = button === "middle" ? 4 : 1;
        await view.executeJavaScript(`(() => {
          if (!Array.isArray(globalThis.stageSeen)) {
            globalThis.stageSeen = [];
            for (const name of ["pointerdown", "pointermove"])
              addEventListener(name, event => globalThis.stageSeen.push([event.type, event.clientX, event.clientY]), true);
          }
          scrollTo(0, 0);
          globalThis.stageSeen.length = 0;
        })()`);
        await input.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: 10, y: 10 });
        const start: number[] = await view.executeJavaScript(`(() => {
          const ratio = globalThis.stageSeen[globalThis.stageSeen.length - 1][1] / 10;
          const box = document.querySelector("${String(target)}").getBoundingClientRect();
          globalThis.stageSeen.length = 0;
          const grab = getComputedStyle(document.body).cursor === "grab" ? 1 : 0;
          return [(box.left + Math.min(box.width / 2, 100)) / ratio, (box.top + Math.min(box.height / 2, 100)) / ratio, grab];
        })()`);
        const x = Number(start[0]);
        const y = Number(start[1]);
        if (isSpaceHeld === true)
          await input.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", code: "Space", key: " ", windowsVirtualKeyCode: 32 });
        const ready: number = await view.executeJavaScript("document.documentElement.classList.contains('is-pan-ready') ? 1 : 0");
        await input.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button, buttons, clickCount: 1, pointerType });
        for (const step of [1, 2, 3, 4])
          await input.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: x - 25 * step, y: y - 10 * step, button, buttons, pointerType });
        const grabbing: number = await view.executeJavaScript("getComputedStyle(document.body).cursor === 'grabbing' ? 1 : 0");
        await input.sendCommand("Input.dispatchMouseEvent", { type: "mouseReleased", x: x - 100, y: y - 40, button, buttons: 0, clickCount: 1, pointerType });
        if (isSpaceHeld === true)
          await input.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", code: "Space", key: " ", windowsVirtualKeyCode: 32 });
        const after: number[] = await view.executeJavaScript(`(() => {
          const seen = globalThis.stageSeen;
          const presses = seen.filter(t => t[0] === "pointerdown");
          const moved = presses.length === 1 ? [presses[0][1] - seen[seen.length - 1][1], presses[0][2] - seen[seen.length - 1][2]] : [0, 0];
          const root = document.documentElement;
          return [scrollX, scrollY, ...moved, presses.length, root.classList.contains("is-panning") ? 1 : 0,
            Math.max(0, root.scrollWidth - root.clientWidth), Math.max(0, root.scrollHeight - root.clientHeight)];
        })()`);
        found.push([...after.slice(0, 6), Number(start[2]), ready, grabbing, ...after.slice(6)]);
      }
      return found;
    }, [CanvasFrames.STAGE, plan.target, plan.button, plan.pointerType, plan.isSpaceHeld]);
    return results.map(t => new StageDrag(t));
  }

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

test("dragging the canvas stage's titles, or anywhere with Space held, pans it under the pointer by mouse, pen and middle button at 100% and 200%, "
  + "in light and dark, while a plain drag inside an artboard leaves it in place", async ({ app }, testInfo) => {
  const page = await CanvasFrames.showCanvasAsync(app, CanvasFrames.DESIGN);
  await expect.poll(() => CanvasFrames.placeOfAsync(app, 1), TeamRunApp.pollOf(60_000)).toEqual(new StagePlace(false, false, false));

  for (const look of CanvasFrames.LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    if (look === "dark")
      await CanvasFrames.darkenStageAsync(app);
    await CanvasFrames.chooseAsync(page, "100%");
    await CanvasFrames.attachAsync(app, testInfo, `before-drag-${look}`);
    for (const plan of CanvasFrames.DRAGS.slice(0, 1))
      expect((await CanvasFrames.dragAsync(app, plan)).map(t => t.summary), `${look} shot ${plan.name}`).toEqual([plan.expected]);
    await CanvasFrames.attachAsync(app, testInfo, `dragged-${look}`);
    for (const zoom of CanvasFrames.ZOOMS) {
      await CanvasFrames.chooseAsync(page, zoom);
      for (const plan of CanvasFrames.DRAGS) {
        const drags = await CanvasFrames.dragAsync(app, plan);
        expect(drags.map(t => t.summary), `${look} ${zoom} ${plan.name}: ${JSON.stringify(drags)}`).toEqual([plan.expected]);
      }
    }
  }
});
