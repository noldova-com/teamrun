/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";

import { EarlierStepsCase } from "../../../fixtures/earlier-steps-case.fixture";
import { FilledResultCase } from "../../../fixtures/filled-result-case.fixture";
import { FoldedStepsCase } from "../../../fixtures/folded-steps-case.fixture";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with a very long sub-agent result just opened", { timeout: 2 * HistoryView.revealLimit }, () => {
  const longCount = 6_000;
  const shortCount = 2_000;
  const before = 12;
  const mostFrames = 200;
  let count = longCount;
  let feed: OtherChatsFeed;

  const blocks = (): HTMLElement[] => feed.all(".sub-agent-output p");
  const isWhole = (): boolean => blocks().at(-1)?.textContent === `Finding ${count - 1} in the parser.`;
  const viewport = (): HTMLElement => Required.of(feed.view.viewport());
  const scrollTo = (top: number): void => {
    viewport().dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport().scrollTop = top;
  };
  const framesAsync = async (isDone: () => boolean, seen: () => void = () => undefined): Promise<void> => {
    for (let frame = 0; !isDone(); frame++) {
      if (frame === mostFrames)
        throw new Error(`The result shows ${blocks().length} of ${count} paragraphs after ${frame} frames: ${feed.shownTexts(".call-body, .work-message").join(" ").slice(0, 200)}`);
      await HistoryView.renderedFrameAsync();
      seen();
    }
  };
  const agent = new SubAgent("ta", "Explore", "Explore the parser", null, SubAgentStatus.Completed, false, 3, 1200);
  const explored = (first: number = 0): readonly MessageDetail[] => [new MessageDetail(first, DetailKind.SubAgent, agent.description, agent.toJson(), SampleData.timestamp),
    new MessageDetail(first + 1, DetailKind.Note, Array.from({ length: count }, (_, index) => `Finding ${index} in the parser.`).join("\n\n"), { toolUseId: "ta" }, SampleData.timestamp)];
  const askBefore = (): OtherChatsFeed => {
    for (let index = 0; index < before; index++)
      feed.own(`Message ${index}.\n\nIts second line.`, 0);
    return feed;
  };
  const openAsync = async (after: number): Promise<void> => {
    askBefore().replyWith([...explored(), SampleData.detail(2, DetailKind.Text, "All read.")], 1, MessageStatus.Completed);
    for (let index = 0; index < after; index++)
      feed.own(`Later ${index}.\n\nIts second line.`, 2);
    await feed.openAsync();
    if (after > 0)
      await feed.scrollToAsync(`m${before}`, -100);
    await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1), MarkdownWait.coldImport);
  };
  const pressAsync = async (opener: string = ".run-toggle"): Promise<void> => {
    Required.of(feed.all(opener).at(-1)).click();
    await framesAsync(() => blocks().length > 2);
  };
  const placesAsync = async (part: () => Element | null | undefined): Promise<readonly number[]> => {
    const places: number[] = [];
    await framesAsync(isWhole, () => places.push(feed.view.insideOf(part())));
    await feed.view.settleAsync();
    return [...places, feed.view.insideOf(part())];
  };
  const expectStill = (places: readonly number[], place: number): void => {
    expect(places.length).toBeGreaterThan(2);
    expect(places.filter(t => !(Math.abs(t - place) < 1))).toEqual([]);
  };

  beforeEach(() => {
    count = longCount;
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  it.each(FilledResultCase.places)("keeps the pressed step in its place while the result fills in $place", async ({ after }) => {
    await openAsync(after);
    const place = feed.view.insideOf(feed.all(".run-toggle")[0]);
    await pressAsync();

    expectStill(await placesAsync(() => feed.all(".run-toggle")[0]), place);
  });

  it.each(FilledResultCase.places)("keeps the paragraph the person scrolled to in its place while the rest fills in $place", async ({ after }) => {
    await openAsync(after);
    await pressAsync();
    const read = Required.of(blocks()[30]);
    scrollTo(viewport().scrollTop + feed.view.insideOf(read) - 100);
    await HistoryView.renderedFrameAsync();
    const isFilling = !isWhole();
    const places = await placesAsync(() => read);

    expect(isFilling).toBe(true);
    expectStill(places, 100);
  });

  it.each(FilledResultCase.places)("keeps the chat's last text in its place when the person goes to the end while a result fills in $place", async ({ after }) => {
    await openAsync(after);
    await pressAsync();
    scrollTo(viewport().scrollHeight);
    await HistoryView.renderedFrameAsync();
    const isFilling = !isWhole();
    const last = (): Element | undefined => feed.all("nol-teamrun-history-message .nol-markdown-view").at(-1);
    const place = feed.view.insideOf(last());
    const places = await placesAsync(last);

    expect([isFilling, Math.round(feed.view.fromEnd())]).toEqual([true, 0]);
    expectStill(places, place);
  });

  it.each(FilledResultCase.places)("grows a result of 56 KB downward only, with the pressed step and the paragraph being read in their places, in $place", async ({ after }) => {
    count = shortCount;
    await openAsync(after);
    const place = feed.view.insideOf(feed.all(".run-toggle")[0]);
    const heights = [viewport().scrollHeight];
    await pressAsync();
    const read = Required.of(blocks()[10]);
    const line = feed.view.insideOf(read);
    const isFilling = !isWhole();
    const offs: number[] = [];
    const see = (): void => {
      heights.push(viewport().scrollHeight);
      offs.push(Math.abs(feed.view.insideOf(feed.all(".run-toggle")[0]) - place), Math.abs(feed.view.insideOf(read) - line));
    };
    see();
    await framesAsync(isWhole, see);
    await feed.view.settleAsync();
    see();

    expect([isFilling, read.isConnected]).toEqual([true, true]);
    expect(heights.filter((t, index) => index > 0 && t < Required.of(heights[index - 1]))).toEqual([]);
    expect(Required.of(heights.at(-1))).toBeGreaterThan(Required.of(heights[1]));
    expect(offs.filter(t => !(t < 1))).toEqual([]);
  });

  it.each(FilledResultCase.places)("keeps the scrollbar at the chat's end while a result of 56 KB fills in $place", async ({ after }) => {
    count = shortCount;
    await openAsync(after);
    await pressAsync();
    const isFilling = !isWhole();
    scrollTo(viewport().scrollHeight);
    const last = (): Element | undefined => feed.all("nol-teamrun-history-message .nol-markdown-view").at(-1);
    const ends: number[] = [];
    const places: number[] = [];
    const see = (): void => {
      ends.push(Math.round(feed.view.fromEnd()));
      places.push(feed.view.insideOf(last()));
    };
    await HistoryView.renderedFrameAsync();
    see();
    await framesAsync(isWhole, see);
    await feed.view.settleAsync();
    see();

    expect([isFilling, ends.filter(t => t !== 0)]).toEqual([true, []]);
    expect(places.filter(t => !(Math.abs(t - Required.of(places.at(-1))) < 1))).toEqual([]);
  });

  it.each([new FilledResultCase("above", 12, 2), new FilledResultCase("below", 12, before + 6)])("keeps the message the person jumped to in its place while a result fills in, with the message $place the result", async ({ after, asked }) => {
    await openAsync(after);
    await pressAsync();
    feed.view.store().focusMessage(new MessageFocus("c1", `m${asked}`, asked));
    const isFilling = !isWhole();
    const row = (): HTMLElement | null => feed.view.slotOf(asked);
    await Wait.until(() => expect(Math.abs(feed.view.insideOf(row()) - Resources.jumpMarkRoom)).toBeLessThan(1), { timeout: HistoryView.revealLimit });
    const place = feed.view.insideOf(row());
    await framesAsync(() => blocks().length === 0 || isWhole(), () => expect(Math.abs(feed.view.insideOf(row()) - place)).toBeLessThan(1));
    await feed.view.settleAsync();

    expect(isFilling).toBe(true);
    expect(Math.abs(feed.view.insideOf(row()) - place)).toBeLessThan(1);
  });

  const next = new MessageDetail(9, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "tb", title: "Run the tests" }, SampleData.timestamp);
  const earlier = new MessageDetail(0, DetailKind.Command, "> npm ci", { itemType: "commandExecution", status: "completed" }, SampleData.timestamp);
  const openRunningAsync = async (above: number, steps: readonly MessageDetail[]): Promise<void> => {
    for (let round = 0; round < above; round++)
      askBefore();
    feed.put(before * above, `m${before * above - 1}`, steps, MessageStatus.Running, 1);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1), MarkdownWait.coldImport);
  };
  const openLiveAsync = async (above: number, steps: readonly MessageDetail[]): Promise<void> => {
    await openRunningAsync(above, steps);
    await pressAsync(".step-live-toggle");
  };
  const openWholeAsync = async (): Promise<void> => {
    const placeNow = (): number => feed.view.insideOf(feed.all(".step-live-toggle, .call-row").at(-1));
    await pressAsync(".step-live-toggle");
    const place = placeNow();
    const places: number[] = [];
    await framesAsync(isWhole, () => places.push(placeNow()));
    await feed.view.settleAsync();

    expect([...places, placeNow()].filter(t => !(Math.abs(t - place) < 1))).toEqual([]);
  };
  const startNextAsync = async (above: number, steps: readonly MessageDetail[]): Promise<void> => {
    await feed.putAsync(before * above, `m${before * above - 1}`, [...steps, next], MessageStatus.Running, 1);
    await framesAsync(isWhole);
    await feed.view.settleAsync();
  };

  it.each([
    new EarlierStepsCase("as its first step", [], true),
    new EarlierStepsCase("after a step and a text", [earlier, SampleData.detail(1, DetailKind.Text, "Installed.")], true),
    new EarlierStepsCase("after another step, in the opened list", [earlier], false)
  ])("draws a result opened on the live line $place whole at once when the next step starts, and keeps the paragraph the person scrolled to in its place", async ({ steps, isRedrawn }) => {
    const started = [...steps, ...explored(steps.length)];
    await openLiveAsync(1, started);
    const isFilling = !isWhole();
    await framesAsync(isWhole);
    await feed.view.settleAsync();
    const read = Required.of(blocks()[count / 2]);
    scrollTo(viewport().scrollTop + feed.view.insideOf(read) - 100);
    await feed.view.settleAsync();
    const sizes: number[] = [];
    const drawn = new MutationObserver(() => sizes.push(blocks().length));
    drawn.observe(viewport(), { childList: true, subtree: true });
    await startNextAsync(1, started);
    drawn.disconnect();

    expect([isFilling, read.isConnected, sizes.filter(t => t > 0 && t < count)]).toEqual([true, !isRedrawn, []]);
    expect(Math.abs(feed.view.insideOf(blocks()[count / 2]) - 100)).toBeLessThan(1);
  });

  it.each([
    new FoldedStepsCase("in a run opened before", [earlier], true),
    new FoldedStepsCase("alone in its run after a step and a text", [earlier, SampleData.detail(1, DetailKind.Text, "Installed.")], false)
  ])("keeps the pressed line in its place when the person opens the steps with the live one's result in view, $place", async ({ steps, isOpenedBefore }) => {
    count = shortCount;
    feed.set(Resources.showLastTextOnlySetting, true);
    await openRunningAsync(1, [...steps, ...explored(steps.length)]);
    if (isOpenedBefore) {
      await feed.clickAsync(".activity-toggle");
      await openWholeAsync();
      await feed.clickAsync(".activity-toggle");
    }
    await openWholeAsync();
    const toggle = (): HTMLElement => Required.of(feed.all(".activity-toggle").at(-1));
    scrollTo(viewport().scrollTop + feed.view.insideOf(toggle()) - 100);
    await feed.view.settleAsync();
    const place = feed.view.insideOf(toggle());
    toggle().click();
    await framesAsync(() => toggle().getAttribute("aria-expanded") === "true" && isWhole());
    await feed.view.settleAsync();

    expect([toggle().getAttribute("aria-expanded"), Math.round(place)]).toEqual(["true", 100]);
    expect(Math.abs(feed.view.insideOf(toggle()) - place)).toBeLessThan(1);
  });

  it("keeps the view at the chat's end when the next step starts after an opened live one", async () => {
    count = shortCount;
    await openLiveAsync(1, explored());
    await framesAsync(isWhole);
    scrollTo(viewport().scrollHeight);
    await feed.view.settleAsync();
    await startNextAsync(1, explored());

    expect(Math.round(feed.view.fromEnd())).toBe(0);
  });

  it("keeps the message being read above an opened live step in its place when the next step starts", async () => {
    count = shortCount;
    await openLiveAsync(2, explored());
    await framesAsync(isWhole);
    scrollTo(0);
    await feed.view.settleAsync();
    const row = (): HTMLElement | null => feed.view.slotOf(2);
    const place = feed.view.insideOf(row());
    await feed.putAsync(before * 2, `m${before * 2 - 1}`, [...explored(), next], MessageStatus.Running, 1);
    await feed.view.settleAsync();

    expect(viewport().scrollTop).toBe(0);
    expect(Math.abs(feed.view.insideOf(row()) - place)).toBeLessThan(1);
  });

  it("keeps the text being read above an opened live step of the same reply in its place when the next step starts", async () => {
    count = shortCount;
    const steps = [SampleData.detail(0, DetailKind.Text, Array.from({ length: 60 }, (_, index) => `Plan ${index} for the parser.`).join("\n\n")), ...explored(1)];
    await openLiveAsync(1, steps);
    await framesAsync(isWhole);
    const read = (): HTMLElement => Required.of(feed.all("p").find(t => t.textContent === "Plan 10 for the parser."));
    scrollTo(viewport().scrollTop + feed.view.insideOf(read()) - 100);
    await feed.view.settleAsync();
    const place = feed.view.insideOf(read());
    const opened = Required.of(blocks()[0]);
    const below = feed.view.insideOf(opened) - viewport().clientHeight;
    await startNextAsync(1, steps);

    expect([Math.round(place), below > 0, opened.isConnected]).toEqual([100, true, false]);
    expect(Math.abs(feed.view.insideOf(read()) - place)).toBeLessThan(1);
  });

  it("starts with the first piece of a result opened from a line of work", async () => {
    feed.own("Go.", 0).reply("Asking Bob.", 1).from("Bob", "It's checked.", 2).put(3, "m2", explored(), MessageStatus.Running, 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all("button.work-row")).toHaveLength(1), MarkdownWait.coldImport);
    await pressAsync("button.work-row");
    const isFilling = !isWhole();
    await framesAsync(isWhole);

    expect(isFilling).toBe(true);
  });
});
