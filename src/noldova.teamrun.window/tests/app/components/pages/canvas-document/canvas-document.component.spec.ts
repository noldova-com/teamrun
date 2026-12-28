/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WebViewEventKind } from "@noldova/desktop.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { CanvasView, PageRequest } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { onTestFinished } from "vitest";

import { CanvasTab } from "../../../../fixtures/canvas-tab.fixture";
import { DeferredResponse } from "../../../../fixtures/deferred-response.fixture";
import { PartReads } from "../../../../fixtures/part-reads.fixture";
import { PagesWindow, PagesWindowContext } from "../../../../fixtures/pages-window.fixture";
import { RowSize } from "../../../../fixtures/row-size.fixture";
import { Wait } from "../../../../fixtures/wait.fixture";

describe("CanvasDocumentComponent", () => {
  let context: PagesWindowContext;

  beforeEach(() => {
    context = new PagesWindowContext();
    context.answerModule("teamrun.canvasOpen", () => PagesWindow.canvasView(2).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it("opens its view on the canvas's own pane and the pages' profile before asking for the canvas, then goes to its stage and names the tab", async () => {
    const tab = await CanvasTab.openAsync(context);

    expect([tab.view.pane.name.toString(), tab.view.pane.instance, tab.view.profileKey]).toEqual(["teamrun.canvas", PagesWindow.canvasId, "pages"]);
    expect(tab.view.navigations).toEqual([PagesWindow.canvasAddress]);
    expect(context.requests.map(t => [t.method, t.parameters]))
      .toEqual([["teamrun.canvasOpen", new PageRequest(PagesWindow.canvasId, null).toJson()]]);
    expect(context.updates.map(t => [t.name, t.instance, t.update.title])).toEqual([["teamrun.canvas", PagesWindow.canvasId, "Sign-up flows"]]);
    await Wait.until(() => expect(tab.view.isShown).toBe(true));
    expect(tab.view.host).toBe(tab.element.querySelector(".nol-teamrun-canvas-view"));
  });

  it("draws the canvas's title in the toolbar at the kit's row height with the row's corners", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    const tab = await CanvasTab.openAsync(context);
    const title = PartReads.one(tab.element, ".nol-teamrun-canvas-title");

    RowSize.expectHeight(title);
    RowSize.expectCorners(title);
  });

  it("reloads its stage in place when the canvas changes, and leaves it for another page's change or what isn't a page", async () => {
    const tab = await CanvasTab.openAsync(context);

    context.emitModule("teamrun.pageUpdated", PagesWindow.page().toJson());
    context.emitModule("teamrun.pageUpdated", { id: PagesWindow.canvasId });
    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(3).toJson());

    await Wait.until(() => expect(tab.view.calls.filter(t => t === "reload")).toEqual(["reload"]));
    expect([tab.opens, tab.view.navigations.length]).toEqual([2, 1]);
  });

  it("goes to its stage rather than reloading when the canvas changes before the view's first load reaches it", async () => {
    context.pageViews.commits = false;
    const tab = await CanvasTab.openAsync(context);

    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(3).toJson());

    await Wait.until(() => expect(tab.view.navigations).toEqual([PagesWindow.canvasAddress, PagesWindow.canvasAddress]));
    expect(tab.view.calls.filter(t => t === "reload")).toEqual([]);
  });

  it("goes back to its stage when its view shows another page, stays for its stage at an artboard, and then reloads in place on a change", async () => {
    const tab = await CanvasTab.openAsync(context);

    for (const address of ["about:blank", String.empty, `${PagesWindow.canvasAddress}#artboard-a1`])
      tab.view.emit(WebViewEventKind.State, { address, title: String.empty, isLoading: false, canGoBack: false, canGoForward: false });
    await Wait.until(() => expect(tab.view.navigations).toEqual([PagesWindow.canvasAddress, PagesWindow.canvasAddress]));
    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(3).toJson());

    await Wait.until(() => expect(tab.view.calls.filter(t => t === "reload")).toEqual(["reload"]));
    expect(tab.view.navigations).toHaveLength(2);
  });

  it("says it couldn't be opened when its view shows another page and refuses to go back to its stage, with an icon in the icon color", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    const tab = await CanvasTab.openAsync(context);
    tab.view.failNavigation = true;

    tab.view.emit(WebViewEventKind.State, { address: "about:blank", title: String.empty, isLoading: false, canGoBack: false, canGoForward: false });

    await Wait.until(() => expect(tab.heading).toBe("This canvas couldn't be opened"));
    expect(tab.view.navigations).toEqual([PagesWindow.canvasAddress, PagesWindow.canvasAddress]);
    expect(getComputedStyle(PartReads.one(tab.element, ".nol-teamrun-canvas-state-glyph")).color)
      .toBe(AppearanceFixture.readColor(FixtureTheme.theme, ThemeMode.Light, "icon-color"));
  });

  it("leaves its view where it is when the view reports a page before the canvas answers, and then goes to its stage once", async () => {
    const answer = new DeferredResponse();
    context.answerModule("teamrun.canvasOpen", () => answer.promise);
    const tab = CanvasTab.create(context);
    await Wait.until(() => expect(tab.opens).toBe(1));

    tab.view.emit(WebViewEventKind.State, { address: "about:blank", title: String.empty, isLoading: false, canGoBack: false, canGoForward: false });
    expect(tab.view.navigations).toEqual([]);
    answer.resolve(PagesWindow.canvasView().toJson());

    await Wait.until(() => expect(tab.view.navigations).toEqual([PagesWindow.canvasAddress]));
  });

  it("leaves its view and its state as they are when the view sends an event the tab has no part in", async () => {
    const tab = await CanvasTab.openAsync(context);
    const calls = [...tab.view.calls];

    tab.view.emit(WebViewEventKind.ProfileCleared, { profileKey: "teamrun" });

    expect([tab.view.calls, tab.heading]).toEqual([calls, undefined]);
  });

  it("covers its view when the canvas stops or its view crashes, and Reload asks for the canvas again and shows it", async () => {
    const tab = await CanvasTab.openAsync(context);

    context.emitModule("teamrun.pageStopped", PagesWindow.page().toJson());
    await tab.fixture.whenStable();
    const unstopped = tab.heading;
    context.emitModule("teamrun.pageStopped", PagesWindow.canvas(2).toJson());
    await Wait.until(() => expect(tab.heading).toBe("This canvas stopped responding"));
    await tab.reloadAsync();
    await Wait.until(() => expect([tab.heading, tab.view.placements]).toEqual([undefined, 2]));
    tab.view.emit(WebViewEventKind.Crashed);
    await Wait.until(() => expect(tab.heading).toBe("This canvas stopped responding"));
    await tab.reloadAsync();

    await Wait.until(() => expect(tab.view.isShown).toBe(true));
    expect([unstopped, tab.opens, context.pageViews.opened.length]).toEqual([undefined, 3, 1]);
  });

  it("shows its view again, without a reload, once the canvas answers, and keeps the cover of a crashed view or of one that closed", async () => {
    const tab = await CanvasTab.openAsync(context);
    const answered = (): void => context.emitModule("teamrun.pageAnswered", PagesWindow.canvas(2).toJson());

    context.emitModule("teamrun.pageStopped", PagesWindow.canvas(2).toJson());
    await Wait.until(() => expect([tab.heading, tab.view.isShown]).toEqual(["This canvas stopped responding", false]));
    expect(tab.view.bounds).not.toBeNull();
    context.emitModule("teamrun.pageAnswered", PagesWindow.page().toJson());
    await tab.fixture.whenStable();
    expect(tab.heading).toBe("This canvas stopped responding");
    answered();
    await Wait.until(() => expect([tab.heading, tab.view.isShown]).toEqual([undefined, true]));
    expect([tab.opens, tab.view.placements]).toEqual([1, 1]);

    tab.view.emit(WebViewEventKind.Crashed);
    answered();
    await tab.fixture.whenStable();
    expect(tab.heading).toBe("This canvas stopped responding");
    await tab.reloadAsync();
    await Wait.until(() => expect(tab.heading).toBeUndefined());
    tab.view.emit(WebViewEventKind.Closed);
    answered();
    await Wait.until(() => expect(tab.heading).toBe("This canvas couldn't be opened"));
  });

  it("puts its view back when the canvas changes right after it stopped, before the window draws the cover", async () => {
    const tab = await CanvasTab.openAsync(context);
    await Wait.until(() => expect(tab.view.isShown).toBe(true));

    context.emitModule("teamrun.pageStopped", PagesWindow.canvas(2).toJson());
    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(3).toJson());

    await Wait.until(() => expect([tab.heading, tab.view.isShown, tab.view.placements, tab.opens]).toEqual([undefined, true, 2, 2]));
    expect(tab.view.bounds).not.toBeNull();
  });

  it("says it couldn't be opened when its view can't open, its view closes, the canvas can't be read or the stage can't load, "
    + "and Reload opens it again", async () => {
    context.pageViews.failure = new Error("No views.");
    const tab = CanvasTab.create(context);
    await Wait.until(() => expect(tab.heading).toBe("This canvas couldn't be opened"));
    context.pageViews.failure = null;
    await tab.reloadAsync();
    await Wait.until(() => expect(tab.view.navigations).toEqual([PagesWindow.canvasAddress]));
    tab.view.closeFromHost();
    await Wait.until(() => expect(tab.heading).toBe("This canvas couldn't be opened"));
    context.answerModule("teamrun.canvasOpen", () => {
      throw new Error("Gone.");
    });
    await tab.reloadAsync();
    await Wait.until(() => expect(context.pageViews.opened.length).toBe(2));
    await Wait.until(() => expect(tab.heading).toBe("This canvas couldn't be opened"));
    context.answerModule("teamrun.canvasOpen", () => PagesWindow.canvasView(2).toJson());
    tab.view.failNavigation = true;
    await tab.reloadAsync();

    await Wait.until(() => expect(tab.opens).toBe(3));
    await Wait.until(() => expect(tab.heading).toBe("This canvas couldn't be opened"));
  });

  it("keeps only the latest answer when the canvas changes while it is asked for, and drops an answer for a view that closed meanwhile", async () => {
    const tab = await CanvasTab.openAsync(context);
    const first = new DeferredResponse();
    context.answerModule("teamrun.canvasOpen", () => first.promise);
    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(3).toJson());
    context.answerModule("teamrun.canvasOpen", () => PagesWindow.canvasView(4).toJson());
    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(4).toJson());
    await Wait.until(() => expect(tab.view.calls.filter(t => t === "reload").length).toBe(1));
    first.resolve(PagesWindow.canvasView(3).toJson());
    await tab.fixture.whenStable();
    const late = new DeferredResponse();
    context.answerModule("teamrun.canvasOpen", () => late.promise);
    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(5).toJson());
    await Wait.until(() => expect(tab.opens).toBe(4));
    tab.view.close();
    late.resolve(PagesWindow.canvasView(5).toJson());
    await tab.fixture.whenStable();

    expect(tab.view.calls.filter(t => t !== "mount" && t !== "show")).toEqual([`navigate ${PagesWindow.canvasAddress}`, "reload", "close"]);
  });

  it("ignores a failed answer that a newer one has already overtaken, and keeps showing the canvas", async () => {
    const tab = await CanvasTab.openAsync(context);
    const first = new DeferredResponse();
    context.answerModule("teamrun.canvasOpen", () => first.promise);
    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(3).toJson());
    context.answerModule("teamrun.canvasOpen", () => PagesWindow.canvasView(4).toJson());
    context.emitModule("teamrun.pageUpdated", PagesWindow.canvas(4).toJson());
    await Wait.until(() => expect(tab.view.calls.filter(t => t === "reload").length).toBe(1));
    first.reject(new Error("The canvas couldn't be read."));
    await tab.fixture.whenStable();

    expect([tab.heading, tab.opens]).toEqual([undefined, 3]);
  });

  it("closes its view when it goes, and a view that opens after it went", async () => {
    const tab = await CanvasTab.openAsync(context);
    const opened = tab.view;
    tab.fixture.destroy();
    const gate = new DeferredResponse();
    context.pageViews.waiting = gate.promise.then(() => undefined);
    const late = CanvasTab.create(context);
    late.fixture.destroy();
    gate.resolve(null);

    await Wait.until(() => expect(context.pageViews.opened.length).toBe(2));
    await Wait.until(() => expect(late.view.isClosed).toBe(true));
    expect([opened.isClosed, opened.calls.at(-1)]).toEqual([true, "close"]);
  });

  it("names its toolbar with the tab's title until the canvas answers, then with the canvas's, and offers the zoom menu only once it's open", async () => {
    const answer = new DeferredResponse();
    context.answerModule("teamrun.canvasOpen", () => answer.promise);
    const tab = CanvasTab.create(context);
    await Wait.until(() => expect(tab.opens).toBe(1));
    const before = [tab.name, tab.zoomLabel];
    answer.resolve(PagesWindow.canvasView(2).toJson());

    await Wait.until(() => expect(tab.name).toBe("Sign-up flows"));
    expect(before).toEqual(["", undefined]);
    expect([tab.zoomLabel, tab.zoomName]).toEqual(["100%", "Zoom and focus, 100%"]);
  });

  it("zooms in and out by its buttons and keys, to a step and to 100% from its menu and keys, and shows the zoom its view took", async () => {
    const tab = await CanvasTab.openAsync(context);

    tab.button("zoom-in").click();
    tab.button("zoom-out").click();
    await tab.chooseAsync("50%");
    await Wait.until(() => expect([tab.zoomLabel, tab.zoomName]).toEqual(["50%", "Zoom and focus, 50%"]));
    tab.view.emit(WebViewEventKind.Key, { name: "zoomIn" });
    tab.view.emit(WebViewEventKind.Key, { name: "zoomOut" });
    tab.view.emit(WebViewEventKind.Key, { name: "actualSize" });
    const pressed = tab.press(CanvasTab.withMod({ key: "=", code: "Equal" }));

    await Wait.until(() => expect(tab.zooms).toEqual(["zoom in", "zoom out", "zoom 0.5", "zoom in", "zoom out", "zoom 1", "zoom in"]));
    await Wait.until(() => expect([tab.zoomLabel, tab.zoomName]).toEqual(["100%", "Zoom and focus, 100%"]));
    expect(pressed).toBe(true);
  });

  it("checks the artboard it focuses in its menu until a zoom, a step, 100% or Fit leaves it", async () => {
    const tab = await CanvasTab.openAsync(context);
    const checked: string[] = [];

    await tab.chooseAsync("Pricing & plans");
    checked.push(await tab.focusedAsync());
    tab.button("zoom-in").click();
    checked.push(await tab.focusedAsync());
    await tab.chooseAsync("Pricing & plans");
    tab.button("zoom-out").click();
    checked.push(await tab.focusedAsync());
    await tab.chooseAsync("Pricing & plans");
    await tab.chooseAsync("50%");
    checked.push(await tab.focusedAsync());
    await tab.chooseAsync("Pricing & plans");
    tab.view.emit(WebViewEventKind.Key, { name: "actualSize" });
    checked.push(await tab.focusedAsync());
    await tab.chooseAsync("Pricing & plans");
    await tab.chooseAsync("Fit the canvas");
    checked.push(await tab.focusedAsync());

    expect(checked).toEqual(["Pricing & plans", "", "", "", "", ""]);
  });

  it("fits the whole stage to its view, and focuses each artboard by fitting it with a margin and going to its anchor, from the menu and keys", async () => {
    const tab = await CanvasTab.openAsync(context);
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const area = tab.area;
    const fit = Math.min(area.width / 2000, area.height / 1100);
    const home = Math.min(area.width / (1280 + 96), area.height / (824 + 96));
    const pricing = Math.min(area.width / (576 + 96), area.height / (1004 + 96));

    await tab.chooseAsync("Fit the canvas");
    await tab.chooseAsync("Pricing & plans");
    tab.view.emit(WebViewEventKind.Key, { name: "focusNextArtboard" });
    await Wait.until(() => expect(tab.view.navigations.length).toBe(3));
    tab.view.emit(WebViewEventKind.Key, { name: "fitCanvas" });
    tab.view.emit(WebViewEventKind.Key, { name: "focusNextArtboard" });

    await Wait.until(() => expect(tab.view.navigations.length).toBe(4));
    expect([area.width, area.height]).toEqual([40 * rem, 27.5 * rem]);
    expect(tab.zooms).toEqual([`zoom ${String(fit)}`, `zoom ${String(pricing)}`, `zoom ${String(home)}`, `zoom ${String(fit)}`, `zoom ${String(home)}`]);
    expect(tab.view.navigations.slice(1)).toEqual([`${PagesWindow.canvasAddress}#artboard-a2`, `${PagesWindow.canvasAddress}#artboard-a1`,
      `${PagesWindow.canvasAddress}#artboard-a1`]);
    expect(tab.zoomLabel).toBe(`${String(Math.round(home * 100))}%`);
  });

  it("says it couldn't focus the artboard when its view refuses to go there, and that it couldn't be opened once a reload fails", async () => {
    const tab = await CanvasTab.openAsync(context);
    tab.view.failNavigation = true;

    await tab.chooseAsync("Home");

    await Wait.until(() => expect(tab.heading).toBe("This artboard couldn't be focused"));
    const focusing = tab.detail;
    await tab.reloadAsync();

    await Wait.until(() => expect(tab.heading).toBe("This canvas couldn't be opened"));
    expect([focusing, tab.detail]).toEqual(["TeamRun couldn't move the view to it. Reload to show the whole canvas again.",
      "It may have been removed with its chat. Reload to try again."]);
    expect(tab.view.navigations.slice(1, 2)).toEqual([`${PagesWindow.canvasAddress}#artboard-a1`]);
  });

  it("fits a very large canvas at a quarter at most zoomed out, and leaves out focusing for a canvas with no artboards", async () => {
    const empty = PagesWindow.canvasView(2);
    context.answerModule("teamrun.canvasOpen", () => new CanvasView(empty.page, empty.versions, 2, PagesWindow.canvasAddress, 100_000, 100_000, []).toJson());
    const tab = await CanvasTab.openAsync(context);

    tab.button("zoom").click();
    await Wait.until(() => expect(document.querySelectorAll("button[nol-menu-item]").length).toBeGreaterThan(0));
    const focusing = PartReads.texts(document, "button[nol-menu-item]").filter(t => t.includes("Focus"));
    CanvasTab.menuItem("Fit the canvas").click();
    tab.view.emit(WebViewEventKind.Key, { name: "focusNextArtboard" });
    await tab.fixture.whenStable();

    await Wait.until(() => expect(tab.zooms).toEqual(["zoom 0.25"]));
    expect([focusing, tab.view.navigations.length]).toEqual([[], 1]);
  });

  it("leaves keys alone while composing or repeating and passes on one it doesn't know, and does nothing for a key before the canvas opens", async () => {
    const answer = new DeferredResponse();
    context.answerModule("teamrun.canvasOpen", () => answer.promise);
    const tab = CanvasTab.create(context);
    await Wait.until(() => expect(tab.opens).toBe(1));
    const early = tab.press(CanvasTab.withMod({ key: "=", code: "Equal" }));
    answer.resolve(PagesWindow.canvasView(2).toJson());
    await Wait.until(() => expect(tab.view.navigations.length).toBe(1));

    const pressed = [
      tab.press(CanvasTab.withMod({ key: "=", code: "Equal", isComposing: true })),
      tab.press(CanvasTab.withMod({ key: "=", code: "Equal", repeat: true })),
      tab.press({ key: "a", code: "KeyA" })
    ];
    tab.view.emit(WebViewEventKind.Key, { name: "print" });
    tab.view.emit(WebViewEventKind.Key, { name: "reload" });

    await Wait.until(() => expect(tab.view.calls.filter(t => t === "reload")).toEqual(["reload"]));
    expect([early, ...pressed, tab.zooms.length]).toEqual([true, false, false, false, 0]);
  });

  it("neither zooms nor focuses while the canvas is covered, or once its view has closed", async () => {
    const tab = await CanvasTab.openAsync(context);

    context.emitModule("teamrun.pageStopped", PagesWindow.canvas(2).toJson());
    await Wait.until(() => expect(tab.heading).toBe("This canvas stopped responding"));
    tab.view.emit(WebViewEventKind.Key, { name: "fitCanvas" });
    tab.view.emit(WebViewEventKind.Key, { name: "focusNextArtboard" });
    tab.view.emit(WebViewEventKind.Closed);
    await tab.fixture.whenStable();
    tab.press(CanvasTab.withMod({ key: "=", code: "Equal" }));
    tab.press(CanvasTab.withMod({ key: "0", code: "Digit0" }));
    await tab.fixture.whenStable();

    expect([tab.zooms, tab.view.navigations.length]).toEqual([[], 1]);
  });
});
