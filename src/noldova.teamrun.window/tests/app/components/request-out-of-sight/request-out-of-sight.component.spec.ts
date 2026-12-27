/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { HistoryView } from "../../../fixtures/history-view.fixture";
import { OldRequests } from "../../../fixtures/old-requests.fixture";
import type { RequestFrame } from "../../../fixtures/request-frame.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("RequestOutOfSightComponent", () => {
  let requests: OldRequests;

  const open = async (): Promise<void> => {
    await requests.feed.openWithComposerAsync();
    await requests.waitingAsync(1);
  };
  const lastRow = (): Element | null => requests.feed.all("nol-teamrun-history-message").at(-1) ?? null;
  const expectUnmoved = (frames: readonly RequestFrame[], isShown: boolean): void => {
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.filter(t => t.isShown !== isShown || t.covered > 1)).toEqual([]);
    expect([...new Set(frames.map(t => t.end))]).toHaveLength(1);
  };
  const openRowAsync = async (): Promise<void> => {
    requests.toggle().click();
    await requests.feed.view.settleAsync();
  };
  const bottomOf = (element: Element): number => element.getBoundingClientRect().bottom;

  beforeEach(() => {
    requests = new OldRequests();
  });

  afterEach(() => requests.feed.release());

  it("shows a request far above the chat's end right above the message box, with its time in the name's tooltip and Allow and Deny", async () => {
    requests.talk(4, 0).ask("npm test", 20);
    requests.talk(30, 21);
    await open();

    expect(requests.words()).toBe("pan_tool Lead npm test Allow Deny");
    expect(await requests.timeAsync()).toBe("12:20 PM");
    expect(requests.button("Allow").getBoundingClientRect().height).toBeGreaterThan(0);
    expect(requests.button("Deny").getBoundingClientRect().height).toBeGreaterThan(0);
    const box = Required.of(requests.feed.all(".nol-teamrun-composer-card")[0]);
    expect(bottomOf(Required.of(requests.row()))).toBeLessThanOrEqual(box.getBoundingClientRect().top);
    expect(bottomOf(Required.of(lastRow()))).toBeLessThanOrEqual(Required.of(requests.row()).getBoundingClientRect().top + 1);
  });

  it("gives the chat's end its place above the row as the chat opens, also for a request only a few messages above the view", async () => {
    requests.talk(20, 0).ask("npm test", 20);
    requests.talk(7, 21);
    await open();

    expect(requests.words()).toContain("npm test");
    expect(requests.room()).toBeGreaterThan(0);
    expect(bottomOf(Required.of(lastRow()))).toBeLessThanOrEqual(Required.of(requests.row()).getBoundingClientRect().top + 1);
  });

  it("shows no row at any moment while a chat opens with its request in view", async () => {
    requests.talk(20, 0).ask("npm test", 20);
    expectUnmoved(await requests.framesAsync(open), false);
    expect(requests.room()).toBe(0);
  });

  it("shows the row from the first frame, and covers nothing, when a reply taller than the view comes after the request", async () => {
    requests.talk(4, 0).ask("npm test", 20);
    requests.talkLong(21);
    expectUnmoved(await requests.framesAsync(open), true);
    expect(requests.room()).toBeGreaterThan(0);
  });

  it("shows no row at any moment when a reply taller than the view ends with its request", async () => {
    requests.feed.set(Resources.showLastTextOnlySetting, false);
    requests.talk(4, 0).askAfterLongText("npm test", 20);
    const drawnHeight = (): number => Required.of(lastRow()).getBoundingClientRect().height;
    expectUnmoved(await requests.framesAsync(open), false);
    expect(requests.room()).toBe(0);
    expect(drawnHeight()).toBeGreaterThan(Required.of(requests.feed.view.viewport()).clientHeight);
  });

  it("counts only the requests out of view from the first frame", async () => {
    requests.talk(4, 0).ask("npm test", 20);
    requests.talkLong(21).ask("npm run lint", 30);
    expectUnmoved(await requests.framesAsync(async () => {
      await requests.feed.openWithComposerAsync();
      await requests.waitingAsync(2);
    }), true);
    expect(requests.words()).toContain("npm test");
    expect(requests.words()).not.toContain("more wait");
  });

  it.each([
    { place: "in view", before: 20, after: 0, isShown: false },
    { place: "far above", before: 4, after: 30, isShown: true }
  ])("shows no row for the next chat's request while that chat is still read, and the right one from its first frame, with the request $place", async ({ before, after, isShown }) => {
    requests.talk(before, 0).ask("npm test", 20);
    requests.talk(after, 21);
    const read = requests.holdChat("c2");
    await requests.feed.view.showAsync("c2");
    await requests.feed.view.settleAsync();
    const drawn = requests.feed.all("nol-teamrun-history-message").length;
    const shown = requests.feed.view.showAsync("c1");
    await Wait.until(() => expect(requests.waitingCount()).toBe(1));
    await HistoryView.renderedFrameAsync();
    await HistoryView.renderedFrameAsync();
    expect([drawn, requests.feed.all("nol-teamrun-history-message").length]).toEqual([1, 0]);
    expect(requests.row()).toBeNull();

    const frames = await requests.framesAsync(async () => {
      read();
      await shown;
      await Wait.until(() => expect(requests.feed.all("nol-teamrun-history-message").length).toBeGreaterThan(1));
      await requests.feed.view.settleAsync();
    });
    expectUnmoved(frames, isShown);
  });

  it("names the chat's default teammate by its provider", async () => {
    requests.talk(4, 0).ask("npm test", 20, true);
    requests.talk(30, 21);
    await open();

    expect(requests.words()).toMatch(/^pan_tool ?Codex/u);
  });

  it("says the day too when the request is from an earlier day", async () => {
    requests.talk(4, 0).ask("npm test", -1_440);
    requests.talk(30, 21);
    await open();

    expect(await requests.timeAsync()).toContain("Dec 12");
  });

  it("moves nothing in the chat while it opens at its end", async () => {
    requests.talk(4, 0).ask("npm test", 20);
    requests.talk(30, 21);
    expectUnmoved(await requests.framesAsync(open), true);
  });

  it("stays away while the request is in view, and moves nothing as the reader scrolls to it and away again", async () => {
    requests.talk(4, 0).ask("npm test", 20);
    requests.talk(30, 21);
    await open();
    await requests.goToAsync(9);
    await requests.shownAsync(false);
    expect(requests.room()).toBe(0);

    const row = requests.feed.all("nol-teamrun-history-message[data-message-id=m12]")[0] ?? null;
    const { places } = await requests.feed.view.paintedAsync(async () => {
      await requests.feed.scrollByAsync(600);
      await requests.shownAsync(true);
    }, () => row);
    expect(requests.room()).toBeGreaterThan(0);
    expect(places.length).toBeLessThanOrEqual(2);
  });

  it("shows no row for a request the reader sees as it comes", async () => {
    requests.talk(20, 0);
    const index = requests.work(40);
    await requests.feed.openWithComposerAsync();
    const added: Node[] = [];
    const watch = new MutationObserver(entries => added.push(...entries.flatMap(t => [...t.addedNodes])));
    watch.observe(Required.of(requests.feed.all("nol-teamrun-request-out-of-sight")[0]), { childList: true });
    await requests.askLaterAsync(index, "npm run build", 41);
    await requests.waitingAsync(1);
    watch.disconnect();

    expect(requests.row()).toBeNull();
    expect(added.filter(t => t instanceof HTMLElement)).toEqual([]);
  });

  it("lifts a chat at its end above the row as it comes, and a request opened there covers the end until the reader scrolls on", async () => {
    requests.talk(4, 0);
    const index = requests.work(20);
    requests.talk(30, 21);
    await requests.feed.openWithComposerAsync();
    await requests.askLaterAsync(index, "npm test", 60);
    await requests.shownAsync(true);
    const room = requests.room();
    expect(room).toBeGreaterThan(0);
    expect(requests.feed.view.fromEnd()).toBeLessThan(1);
    expect(bottomOf(Required.of(lastRow()))).toBeLessThanOrEqual(Required.of(requests.row()).getBoundingClientRect().top + 1);

    await openRowAsync();
    const viewport = Required.of(requests.feed.view.viewport());
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: -10 }));
    expect(requests.room()).toBe(room);
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 10 }));
    await requests.feed.view.settleAsync();
    expect(requests.room()).toBeGreaterThan(room);
    expect(requests.feed.view.fromEnd()).toBeLessThan(1);
    expect(bottomOf(Required.of(lastRow()))).toBeLessThanOrEqual(Required.of(requests.row()).getBoundingClientRect().top + 1);
  });

  it("gives the chat's end its place above an opened request by the keys that scroll down, and by no other", async () => {
    requests.talk(4, 0);
    const index = requests.work(20);
    requests.talk(30, 21);
    await requests.feed.openWithComposerAsync();
    await requests.askLaterAsync(index, "npm test", 60);
    await requests.shownAsync(true);
    await openRowAsync();
    const room = requests.room();
    const viewport = Required.of(requests.feed.view.viewport());

    viewport.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(requests.room()).toBe(room);
    viewport.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    expect(requests.room()).toBeGreaterThan(room);
  });

  it("gives the chat's end its place above an opened request with the next new text", async () => {
    requests.talk(4, 0);
    const index = requests.work(20);
    requests.talk(30, 21);
    const last = requests.work(60);
    requests.feed.set(Resources.showLastTextOnlySetting, false);
    await requests.feed.openWithComposerAsync();
    await requests.growAsync(last, 3);
    await requests.askLaterAsync(index, "npm test", 61);
    await requests.shownAsync(true);
    await openRowAsync();
    const room = requests.room();

    await requests.growAsync(last, 4);
    expect(requests.room()).toBeGreaterThan(room);
    expect(requests.feed.view.fromEnd()).toBeLessThan(1);
  });

  it("goes without moving the chat's end, whose next texts fill the place it leaves", async () => {
    requests.talk(4, 0);
    const id = requests.ask("npm test", 20);
    requests.talk(30, 21);
    const last = requests.work(60);
    requests.feed.set(Resources.showLastTextOnlySetting, false);
    await open();
    await requests.growAsync(last, 3);
    const room = requests.room();
    expect(room).toBeGreaterThan(0);

    const { places } = await requests.feed.view.paintedAsync(async () => {
      await requests.answerElsewhereAsync(id);
      await requests.shownAsync(false);
    }, lastRow);
    expect(places).toHaveLength(1);
    expect(requests.room()).toBe(room);

    const grown = await requests.feed.view.paintedAsync(() => requests.growAsync(last, 4), lastRow);
    expect(Math.max(...grown.places) - Math.min(...grown.places)).toBeLessThanOrEqual(1);
    expect(requests.room()).toBeLessThan(room);
    for (let i = 5; i < 11; i++)
      await requests.growAsync(last, i);
    expect(requests.room()).toBe(0);
    expect(requests.feed.view.fromEnd()).toBeLessThan(1);
  });

  it("takes no press in the first half second, then answers with one", async () => {
    requests.talk(4, 0);
    const id = requests.ask("npm test", 20);
    requests.talk(30, 21);
    await open();
    requests.button("Allow").click();
    requests.button("Deny").click();
    await requests.feed.view.settleAsync();
    expect(requests.decided()).toEqual([]);

    await requests.passGuardAsync();
    requests.button("Allow").click();
    await requests.shownAsync(false);
    expect(requests.decided()).toEqual([`${id} yes`]);
  });

  it("shows the oldest of several requests and how many more wait, and then the next one, which takes no press at first either", async () => {
    requests.talk(4, 0);
    const newer = requests.ask("npm run lint", 30);
    const oldest = requests.ask("npm test", 20);
    requests.ask("npm run build", 40);
    requests.talk(30, 41);
    await requests.feed.openWithComposerAsync();
    await requests.waitingAsync(3);
    expect(requests.words()).toContain("npm test");
    expect(requests.words()).toContain("2 more wait");

    await requests.passGuardAsync();
    requests.button("Deny").focus();
    requests.button("Deny").click();
    await requests.waitingAsync(2);
    expect(requests.words()).toContain("npm run lint");
    expect(requests.words()).toContain("1 more waits");
    expect(document.activeElement).toBe(requests.toggle());
    requests.button("Allow").click();
    await requests.feed.view.settleAsync();
    expect(requests.decided()).toEqual([`${oldest} no`]);

    await requests.passGuardAsync();
    requests.button("Allow").click();
    await requests.waitingAsync(1);
    expect(requests.decided()).toEqual([`${oldest} no`, `${newer} yes`]);
    expect(requests.words()).toContain("npm run build");
    expect(requests.words()).not.toContain("more wait");
  });

  it("gives the focus to the message box once the last request is answered in it", async () => {
    requests.talk(4, 0).ask("npm test", 20);
    requests.talk(30, 21);
    await open();
    await requests.passGuardAsync();
    requests.button("Allow").focus();
    requests.button("Allow").click();
    await requests.shownAsync(false);

    expect(Required.of(requests.feed.all("nol-teamrun-composer")[0]).contains(document.activeElement)).toBe(true);
  });

  it("opens the whole request right above the message box, under its row, and moves nothing in the chat", async () => {
    requests.talk(4, 0).ask("npm test", 20);
    requests.talk(30, 21);
    await open();
    const place = requests.toggle().getBoundingClientRect().top;
    const { places } = await requests.feed.view.paintedAsync(async () => {
      requests.toggle().click();
      await requests.feed.view.settleAsync();
    }, lastRow);
    const card = Required.of(Required.of(requests.row()).querySelector("nol-permission-card"));
    expect(card.textContent).toContain("npm test");
    expect(card.getBoundingClientRect().top).toBeGreaterThanOrEqual(bottomOf(requests.toggle()));
    expect(bottomOf(card)).toBeCloseTo(bottomOf(Required.of(requests.row())), 0);
    expect(places).toHaveLength(1);

    requests.toggle().click();
    await requests.feed.view.settleAsync();
    expect(requests.toggle().getBoundingClientRect().top).toBeCloseTo(place, 0);
  });

  it.each([220, 420, 960])("keeps clear of the button to the latest message in a chat %i px wide, also when opened, and leaves the chat its place", async width => {
    requests.feed.release();
    TestBed.resetTestingModule();
    requests = new OldRequests(`${width}px`);
    requests.talk(4, 0).ask("npm test", 20);
    requests.talk(30, 21);
    await open();
    await requests.feed.scrollToAsync("m40");
    const space = (): number => Required.of(requests.row()).getBoundingClientRect().top - bottomOf(Required.of(requests.feed.all(".nol-virtual-list-jump-shown")[0]));
    const spaces = [space()];
    requests.toggle().click();
    await requests.feed.view.settleAsync();
    spaces.push(space());
    expect(bottomOf(requests.toggle())).toBeLessThanOrEqual(bottomOf(Required.of(requests.row())));

    expect(Math.min(...spaces)).toBeGreaterThanOrEqual(4);
    const history = Required.of(requests.feed.all("nol-teamrun-history")[0]).getBoundingClientRect();
    expect(Required.of(requests.row()).getBoundingClientRect().height).toBeLessThanOrEqual(0.6 * history.height + 1);
  });

  it("isn't there in a chat with no open request", async () => {
    requests.talk(5, 0);
    await requests.feed.openWithComposerAsync();

    expect(requests.row()).toBeNull();
  });
});
