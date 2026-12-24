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
  public readonly hasPanned: boolean;
  public readonly isStillPanning: boolean;
  public readonly showsGrab: boolean;
  public readonly isPanReady: boolean;
  public readonly showsGrabbing: boolean;
  public readonly furthestX: number;
  public readonly furthestY: number;
  public readonly scrollbarHeight: number;

  public constructor(values: Readonly<Record<string, number>>) {
    this.scrolledX = values["scrolledX"] ?? Number.NaN;
    this.scrolledY = values["scrolledY"] ?? Number.NaN;
    this.movedX = values["movedX"] ?? Number.NaN;
    this.movedY = values["movedY"] ?? Number.NaN;
    this.presses = values["presses"] ?? Number.NaN;
    this.hasPanned = values["panned"] === 1;
    this.isStillPanning = values["stillPanning"] === 1;
    this.showsGrab = values["grab"] === 1;
    this.isPanReady = values["ready"] === 1;
    this.showsGrabbing = values["grabbing"] === 1;
    this.furthestX = values["furthestX"] ?? Number.NaN;
    this.furthestY = values["furthestY"] ?? Number.NaN;
    this.scrollbarHeight = values["scrollbarHeight"] ?? Number.NaN;
  }

  public get summary(): string {
    return [this.scroll, `pressed ${String(this.presses)}`, this.showsGrab ? "grab" : "no grab", this.isPanReady ? "space ready" : "not ready",
      this.showsGrabbing ? "grabbing" : "not grabbing", this.hasPanned ? "script pans" : "script idle", this.isStillPanning ? "still panning" : "ended"]
      .join(", ");
  }

  private get scroll(): string {
    if (this.movedX >= 40 && this.movedY >= 15 && this.scrolledX >= 40 && Math.abs(this.scrolledX - Math.min(this.movedX, this.furthestX)) <= 1
      && Math.abs(this.scrolledY - Math.min(this.movedY, this.furthestY)) <= 1)
      return "follows the pointer";
    if (this.scrolledX === 0 && this.scrolledY === 0)
      return "stays";
    return this.scrolledX >= 40 && this.movedX <= 0 ? "scrolls against the pointer" : "scrolls on its own";
  }
}

class StageDragPlan {
  public readonly target: "figcaption" | "iframe" | "scrollbar";
  public readonly button: "left" | "middle" | "right";
  public readonly pointerType: "mouse" | "pen" | "touch";
  public readonly keys: "none" | "space" | "ctrl-space" | "space-then-blur";
  public readonly isSecondPointerPressed: boolean;
  public readonly isArtboardFocused: boolean;
  public readonly direction: number;
  public readonly expected: string;
  public readonly expectedWithoutScrollbar: string;

  public constructor(target: "figcaption" | "iframe" | "scrollbar", button: "left" | "middle" | "right", pointerType: "mouse" | "pen" | "touch",
    keys: "none" | "space" | "ctrl-space" | "space-then-blur", expected: string, isSecondPointerPressed: boolean = false, isArtboardFocused: boolean = false,
    direction: number = 1, expectedWithoutScrollbar: string = expected) {
    this.target = target;
    this.button = button;
    this.pointerType = pointerType;
    this.keys = keys;
    this.expected = expected;
    this.isSecondPointerPressed = isSecondPointerPressed;
    this.isArtboardFocused = isArtboardFocused;
    this.direction = direction;
    this.expectedWithoutScrollbar = expectedWithoutScrollbar;
  }

  public expectedFor(drag: StageDrag): string {
    return drag.scrollbarHeight > 0 ? this.expected : this.expectedWithoutScrollbar;
  }

  public get name(): string {
    return [this.pointerType, this.button, this.keys, this.isSecondPointerPressed ? "with a pen pressed too" : String.empty,
      this.isArtboardFocused ? "after focusing the artboard" : String.empty, `on the ${this.target}`].filter(t => t !== String.empty).join(" ");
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
    new StageDragPlan("figcaption", "left", "mouse", "none", "follows the pointer, pressed 1, grab, not ready, grabbing, script pans, ended"),
    new StageDragPlan("figcaption", "left", "pen", "none", "follows the pointer, pressed 1, grab, not ready, grabbing, script pans, ended"),
    new StageDragPlan("figcaption", "middle", "mouse", "none", "follows the pointer, pressed 1, grab, not ready, grabbing, script pans, ended"),
    new StageDragPlan("iframe", "left", "mouse", "space", "follows the pointer, pressed 1, grab, space ready, grabbing, script pans, ended"),
    new StageDragPlan("iframe", "left", "mouse", "none", "stays, pressed 0, grab, not ready, not grabbing, script idle, ended")
  ];

  public static readonly LEFT_ALONE: readonly StageDragPlan[] = [
    new StageDragPlan("figcaption", "right", "mouse", "none", "stays, pressed 1, grab, not ready, not grabbing, script idle, ended"),
    new StageDragPlan("figcaption", "left", "mouse", "none", "follows the pointer, pressed 1, grab, not ready, grabbing, script pans, ended", true),
    new StageDragPlan("scrollbar", "left", "mouse", "none", "scrolls against the pointer, pressed 1, grab, not ready, not grabbing, script idle, ended",
      false, false, -1, "stays, pressed 1, grab, not ready, not grabbing, script idle, ended"),
    new StageDragPlan("iframe", "left", "mouse", "ctrl-space", "stays, pressed 0, grab, not ready, not grabbing, script idle, ended"),
    new StageDragPlan("iframe", "left", "mouse", "space-then-blur", "stays, pressed 0, grab, not ready, not grabbing, script idle, ended"),
    new StageDragPlan("iframe", "left", "mouse", "space", "stays, pressed 0, grab, not ready, not grabbing, script idle, ended", false, true),
    new StageDragPlan("figcaption", "left", "touch", "none", "scrolls on its own, pressed 1, grab, not ready, not grabbing, script idle, ended")
  ];

  public static readonly ZOOMS: readonly string[] = ["100%", "200%"];

  public static readonly REACHED: string = "every move reaches an artboard";

  public static readonly PREPARE_STAGE: string = `(() => {
    if (!Array.isArray(globalThis.stageSeen)) {
      globalThis.stageSeen = [];
      for (const name of ["pointerdown", "pointermove"])
        addEventListener(name, event => globalThis.stageSeen.push([event.type, event.pointerType, event.clientX, event.clientY]), true);
      addEventListener("contextmenu", event => event.preventDefault(), true);
      new MutationObserver(() => {
        if (document.documentElement.classList.contains("is-panning"))
          globalThis.stagePanned = true;
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    }
    globalThis.stageSeen.length = 0;
    globalThis.stagePanned = false;
  })()`;

  private static async scrollBackAsync(app: TeamRunApp, drag: string): Promise<void> {
    const from = await CanvasFrames.scrolledToAsync(app);
    await app.electronApp.evaluate(async ({ webContents }, stage) => {
      for (const view of webContents.getAllWebContents().filter(t => new RegExp(stage, "u").test(t.getURL()) && !t.isLoading())) {
        const [x, y]: [number, number] = await view.executeJavaScript("[scrollX, scrollY]");
        if (x === 0 && y === 0)
          continue;
        if (!view.debugger.isAttached())
          view.debugger.attach("1.3");
        await view.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseWheel", x: 10, y: 10, deltaX: -2 * x, deltaY: -2 * y });
      }
    }, CanvasFrames.STAGE);
    await expect.poll(() => CanvasFrames.scrolledToAsync(app), { message: `${drag}: the wheel scrolls the stage back from ${from.join(" and ")}`,
      ...TeamRunApp.pollOf(5_000) }).toEqual(from.map(() => "0,0"));
  }

  private static scrolledToAsync(app: TeamRunApp): Promise<readonly string[]> {
    return app.electronApp.evaluate(async ({ webContents }, stage) => {
      const places: string[] = [];
      for (const view of webContents.getAllWebContents().filter(t => new RegExp(stage, "u").test(t.getURL()) && !t.isLoading()))
        places.push(await view.executeJavaScript("scrollX + ',' + scrollY"));
      return places;
    }, CanvasFrames.STAGE);
  }

  public static async dragAsync(app: TeamRunApp, plan: StageDragPlan): Promise<readonly StageDrag[]> {
    await CanvasFrames.scrollBackAsync(app, plan.name);
    if (plan.target === "iframe")
      await expect.poll(() => CanvasFrames.artboardReachAsync(app), { message: `${plan.name}: a move at the press point reaches the artboard, not the stage`,
        ...TeamRunApp.pollOf(5_000) }).toBe(CanvasFrames.REACHED);
    const results = await app.electronApp.evaluate(async ({ webContents },
      [stage, button, pointerType, keys, isSecondPointerPressed, isArtboardFocused, direction, prepare, measure]) => {
      const views = webContents.getAllWebContents().filter(t => new RegExp(String(stage), "u").test(t.getURL()) && !t.isLoading());
      const found: Record<string, number>[] = [];
      for (const view of views) {
        if (!view.debugger.isAttached())
          view.debugger.attach("1.3");
        const input = view.debugger;
        const buttons = button === "middle" ? 4 : button === "right" ? 2 : 1;
        const sign = Number(direction);
        const isTouch = pointerType === "touch";
        await view.executeJavaScript(String(prepare));
        await input.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: 10, y: 10 });
        const start: Record<string, number> = await view.executeJavaScript(String(measure));
        const x = Number(start["x"]);
        const y = Number(start["y"]);
        if (isArtboardFocused === true) {
          await input.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
          await input.sendCommand("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
        }
        if (keys !== "none")
          await input.sendCommand("Input.dispatchKeyEvent",
            { type: "keyDown", code: "Space", key: " ", windowsVirtualKeyCode: 32, modifiers: keys === "ctrl-space" ? 2 : 0 });
        if (keys === "space-then-blur") {
          await view.executeJavaScript("dispatchEvent(new FocusEvent('blur'))");
        }
        const ready: number = await view.executeJavaScript("document.documentElement.classList.contains('is-pan-ready') ? 1 : 0");
        if (isTouch)
          await input.sendCommand("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        else
          await input.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button, buttons, clickCount: 1, pointerType });
        for (const step of [1, 2, 3, 4]) {
          if (isTouch)
            await input.sendCommand("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - sign * 25 * step, y: y - sign * 10 * step }] });
          else
            await input.sendCommand("Input.dispatchMouseEvent",
              { type: "mouseMoved", x: x - sign * 25 * step, y: y - sign * 10 * step, button, buttons, pointerType });
        }
        const grabbing: number = await view.executeJavaScript("getComputedStyle(document.body).cursor === 'grabbing' ? 1 : 0");
        if (isSecondPointerPressed === true) {
          await input.sendCommand("Input.dispatchMouseEvent",
            { type: "mousePressed", x: x - 60, y, button: "left", buttons: 1, clickCount: 1, pointerType: "pen" });
          await input.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + 40, y: y + 40, button: "left", buttons: 1, pointerType: "pen" });
          await input.sendCommand("Input.dispatchMouseEvent",
            { type: "mouseReleased", x: x + 40, y: y + 40, button: "left", buttons: 0, clickCount: 1, pointerType: "pen" });
        }
        if (isTouch)
          await input.sendCommand("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        else
          await input.sendCommand("Input.dispatchMouseEvent",
            { type: "mouseReleased", x: x - sign * 100, y: y - sign * 40, button, buttons: 0, clickCount: 1, pointerType });
        if (keys === "space" || keys === "ctrl-space")
          await input.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", code: "Space", key: " ", windowsVirtualKeyCode: 32 });
        const after: Record<string, number> = await view.executeJavaScript(`(() => {
          const seen = globalThis.stageSeen.filter(t => t[1] === "${String(pointerType)}");
          const presses = seen.filter(t => t[0] === "pointerdown");
          const last = seen[seen.length - 1];
          const root = document.documentElement;
          return {
            scrolledX: scrollX,
            scrolledY: scrollY,
            movedX: presses.length === 1 ? presses[0][2] - last[2] : 0,
            movedY: presses.length === 1 ? presses[0][3] - last[3] : 0,
            presses: presses.length,
            panned: globalThis.stagePanned ? 1 : 0,
            stillPanning: root.classList.contains("is-panning") ? 1 : 0,
            furthestX: Math.max(0, root.scrollWidth - root.clientWidth),
            furthestY: Math.max(0, root.scrollHeight - root.clientHeight)
          };
        })()`);
        found.push({ ...after, grab: Number(start["grab"]), scrollbarHeight: Number(start["scrollbarHeight"]), ready, grabbing });
      }
      return found;
    }, [CanvasFrames.STAGE, plan.button, plan.pointerType, plan.keys, plan.isSecondPointerPressed, plan.isArtboardFocused, plan.direction,
      CanvasFrames.PREPARE_STAGE, CanvasFrames.startScriptOf(plan.target)]);
    return results.map(t => new StageDrag(t));
  }

  public static async artboardReachAsync(app: TeamRunApp): Promise<string> {
    return app.electronApp.evaluate(async ({ webContents }, [stage, prepare, measure, reached]) => {
      const views = webContents.getAllWebContents().filter(t => new RegExp(String(stage), "u").test(t.getURL()) && !t.isLoading());
      const missed: string[] = [];
      for (const view of views) {
        if (!view.debugger.isAttached())
          view.debugger.attach("1.3");
        const input = view.debugger;
        await view.executeJavaScript(String(prepare));
        await view.executeJavaScript("globalThis.stageFrameDrawn = false; requestAnimationFrame(() => { globalThis.stageFrameDrawn = true; });");
        await input.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: 10, y: 10 });
        const ratio: number = await view.executeJavaScript("globalThis.stageSeen[globalThis.stageSeen.length - 1][2] / 10");
        const start: Record<string, number> = await view.executeJavaScript(String(measure));
        const artboards = view.mainFrame.framesInSubtree.filter(t => t !== view.mainFrame);
        await Promise.all(artboards.map(t => t.executeJavaScript("if (globalThis.artboardMoves === undefined) "
          + "addEventListener('pointermove', () => { globalThis.artboardMoves++; }, true); globalThis.artboardMoves = 0;")));
        await input.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: Number(start["x"]), y: Number(start["y"]) });
        const moves: unknown[] = await Promise.all(artboards.map(t => t.executeJavaScript("globalThis.artboardMoves")));
        const page: Record<string, string | number> = await view.executeJavaScript(`(() => {
          const hit = document.elementFromPoint(${String(Number(start["x"]) * ratio)}, ${String(Number(start["y"]) * ratio)});
          return {
            stageMoves: globalThis.stageSeen.splice(0).filter(t => t[0] === "pointermove").length,
            classes: document.documentElement.className,
            scroll: scrollX + "," + scrollY,
            frame: globalThis.stageFrameDrawn ? "drawn" : "not drawn",
            hit: hit === null ? "nothing" : hit.tagName.toLowerCase(),
            visibility: document.visibilityState,
            focus: document.hasFocus() ? "focused" : "not focused"
          };
        })()`);
        if (Number(page["stageMoves"]) > 0 || !moves.some(t => Number(t) > 0))
          missed.push([`press point ${String(start["x"])},${String(start["y"])} hits ${String(page["hit"])}`,
            `artboard moves [${moves.map(String).join(",")}]`, `stage moves ${String(page["stageMoves"])}`,
            `stage classes "${String(page["classes"])}"`, `scroll ${String(page["scroll"])}`,
            `frame ${String(page["frame"])}`, `${String(page["visibility"])}, ${String(page["focus"])}`].join("; "));
      }
      return missed.length === 0 ? String(reached) : missed.join(" | ");
    }, [CanvasFrames.STAGE, CanvasFrames.PREPARE_STAGE, CanvasFrames.startScriptOf("iframe"), CanvasFrames.REACHED]);
  }

  public static startScriptOf(target: string): string {
    return `(() => {
      const seen = globalThis.stageSeen;
      const ratio = seen[seen.length - 1][2] / 10;
      const root = document.documentElement;
      const isScrollbar = "${target}" === "scrollbar";
      const box = document.querySelector(isScrollbar ? "main" : "${target}").getBoundingClientRect();
      seen.length = 0;
      return {
        x: (isScrollbar ? 30 : box.left + Math.min(box.width / 2, 100)) / ratio,
        y: (isScrollbar ? (root.clientHeight + innerHeight) / 2 : box.top + Math.min(box.height / 2, 100)) / ratio,
        grab: getComputedStyle(document.body).cursor === "grab" ? 1 : 0,
        scrollbarHeight: innerHeight - root.clientHeight
      };
    })()`;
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
    await page.locator("nol-teamrun-canvas-document button[data-action=\"zoom\"]").press("Enter");
    await page.locator("button[nol-menu-item]", { hasText: item }).press("Enter");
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

test("the canvas stage leaves the right button, a second pointer, touch, its scrollbar, Space with Ctrl, Space held while it lost focus and Space "
  + "inside a focused artboard to their own behaviour", async ({ app }) => {
  await CanvasFrames.showCanvasAsync(app, CanvasFrames.DESIGN);
  await expect.poll(() => CanvasFrames.placeOfAsync(app, 1), TeamRunApp.pollOf(60_000)).toEqual(new StagePlace(false, false, false));

  for (const plan of CanvasFrames.LEFT_ALONE) {
    const drags = await CanvasFrames.dragAsync(app, plan);
    expect(drags.map(t => t.summary), `${plan.name}: ${JSON.stringify(drags)}`).toEqual(drags.map(t => plan.expectedFor(t)));
    expect(drags).toHaveLength(1);
  }
});
