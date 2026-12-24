/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import {
  Approval, ApprovalKind, ApprovalStatus, AttachmentContent, BackgroundTask, BackgroundTaskStatus, ContentClip, ContentRange, DetailKind, EventName, MessageAuthor,
  MessageDetail, MessageIdParams, MessageStatus, MethodName, PlanStep, PlanStepStatus, ReplyPlan, ReplyRetryingPayload, Resources as ProtocolResources
} from "@noldova/teamrun.protocol";
import { ClipboardWriter, VirtualListAlign } from "@noldova/ui.components.angular";
import { AppearanceFixture, ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { BackgroundCase } from "../../../fixtures/background-case.fixture";
import { DotGap } from "../../../fixtures/dot-gap.fixture";
import { EarlierRead } from "../../../fixtures/earlier-read.fixture";
import { ImagePixels } from "../../../fixtures/image-pixels.fixture";
import { LineGap } from "../../../fixtures/line-gap.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { ReplyMoment } from "../../../fixtures/reply-moment.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { StepsPointer } from "../../../fixtures/steps-pointer.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { VisibleText } from "../../../fixtures/visible-text.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import type { ConversationHistorySource } from "../../../../src/app/models/conversation-history-source";
import { SourceRows } from "../../../../src/app/models/source-rows";
import { UsageFormatterService } from "../../../../src/app/services/usage-formatter.service";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with replies joined under one header", () => {
  const texts = ["The build passed.", "Bob fixed the link.", "Nothing is left."] as const;
  const step = new MessageDetail(0, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
  const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the release.", 0);
  });

  afterEach(() => feed.release());

  const joined = (): OtherChatsFeed => texts.reduce((all, text, index) => all.reply(text, index + 1), feed);
  const rowOf = (messageId: string): HTMLElement => Required.of(feed.all(`[data-message-id=${messageId}]`)[0]);
  const footerOf = (messageId: string): HTMLElement => Required.of(rowOf(messageId).querySelector<HTMLElement>(".nol-message-footer"));
  const copying = (): (string | undefined)[] => feed.all(".nol-message-copy").map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"]);
  const places = (): number[] => feed.all(".nol-markdown-paragraph").map(t => t.getBoundingClientRect().top);
  const clipboard = (): ClipboardWriterFixture => {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new Error("The clipboard is not the fixture's.");
    return writer;
  };
  const copiedAsync = async (messageId: string): Promise<readonly string[]> => {
    const writer = clipboard();
    Required.of(rowOf(messageId).querySelector<HTMLElement>(".nol-message-copy")).click();
    await Wait.until(() => expect(writer.texts).toHaveLength(1));
    return writer.texts;
  };
  const expectShownAsync = (messageId: string, opacity: string): Promise<void> =>
    Wait.until(() => expect(getComputedStyle(footerOf(messageId)).opacity).toBe(opacity));

  const momentOf = (name: string, details: readonly MessageDetail[], status: MessageStatus, approval: Approval | null = null): ReplyMoment =>
    new ReplyMoment(name, 3, "m0", details, status, approval);
  const ownersOf = (selector: string): string => feed.all(selector)
    .map(t => Required.of(t.closest<HTMLElement>("[data-message-id]")).dataset["messageId"]).join(" ") || "none";
  const playedAsync = async (moments: readonly ReplyMoment[]): Promise<readonly string[]> => {
    await feed.reply(texts[0], 1).reply(texts[1], 2).openAsync();
    const parts = ["m1", "m2"].map(id => new WatchedPart(id, () => rowOf(id).querySelector(".nol-markdown-paragraph")));
    const seen: string[] = [];
    for (const moment of moments) {
      const shifts = await PartShifts.duringAsync(feed.view, parts, () => feed.playAsync(moment));
      seen.push(`${moment.name}: copy ${ownersOf(".nol-message-copy")}, stats ${ownersOf(".stats-button")}, stop ${ownersOf(".cancel")}, ${shifts.join(", ")}`);
    }
    return seen;
  };
  const focusedButton = (): string => {
    const focused = document.activeElement;
    const name = focused?.matches(".cancel") === true ? "Stop" : focused?.matches(".stats-button") === true ? "Show stats"
      : focused?.matches(".nol-message-copy") === true ? "Copy" : focused?.getAttribute("role") ?? "nothing";
    return `${name} in ${focused?.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"]}`;
  };
  const statsPanel = (): Element | null => document.querySelector("nol-teamrun-reply-stats");
  const statsOwner = (): string | undefined => feed.all(".stats-button[aria-expanded=true]")[0]?.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"];
  const statsNotes = (): (string | null)[] => [...document.querySelectorAll("nol-teamrun-reply-stats .stats-note")].map(t => t.textContent);
  const focusPlace = (): string => statsPanel()?.contains(document.activeElement) === true ? "in the panel" : focusedButton();
  const panelState = (): string => `${statsPanel()?.querySelector(".stats-replies-title")?.textContent}, opened in ${statsOwner()}, `
    + `${document.querySelectorAll("nol-teamrun-reply-stats").length} open, focus ${focusPlace()}`;
  const firstLoaded = (): string => Required.of(feed.view.store().historyOf("c1")?.held
    .find(t => t.author === MessageAuthor.Provider && t.details.some(u => u.kind === DetailKind.Text && !String.isNullOrWhitespace(u.text)))).id;
  const showAsync = async (messageId: string): Promise<void> => {
    for (let step = 0; step < 400 && feed.all(`[data-message-id=${messageId}]`).length === 0; step++)
      await feed.scrollByAsync(-Required.of(feed.view.viewport()).clientHeight);
    await feed.scrollToAsync(messageId, -100);
  };
  const openStatsAsync = async (messageId: string): Promise<void> => {
    Required.of(footerOf(messageId).querySelector<HTMLElement>(".stats-button")).click();
    await Wait.until(() => expect(statsPanel()?.contains(document.activeElement)).toBe(true));
  };

  it("draws one set of buttons for the joined replies, on the first reply's name row, whose Copy takes every reply's text in order with an empty line between them", async () => {
    await joined().own("Thanks.", 4).reply("You're welcome.", 5).openAsync();

    expect(copying()).toEqual(["m0", "m1", "m4", "m5"]);
    expect(await copiedAsync("m1")).toEqual([texts.join("\n\n")]);
  });

  it("puts the joined replies' one set of buttons on the first reply's name row, after its time, as a reply on its own has them, and nothing under the last reply's text", async () => {
    await joined().own("Thanks.", 4).reply("You're welcome.", 5).own("Bye.", 6).openAsync();
    const box = (messageId: string, selector: string): DOMRect => Required.of(rowOf(messageId).querySelector(selector)).getBoundingClientRect();
    const beside = (messageId: string): boolean[] => {
      const time = box(messageId, ".nol-message-header .nol-message-time");
      return [".nol-message-copy", ".stats-button"].map(t => box(messageId, t)).map(t => t.top < time.bottom && t.bottom > time.top && t.left >= time.right);
    };
    const shown = (messageId: string): number => [...rowOf(messageId).querySelectorAll(".nol-message-copy, .stats-button, .nol-message-header .nol-message-time")]
      .filter(t => t.getClientRects().length > 0).length;
    const under = (messageId: string, next: string): number =>
      rowOf(next).getBoundingClientRect().top - Required.of(feed.all(`[data-message-id=${messageId}] .nol-markdown-paragraph`).at(-1)).getBoundingClientRect().bottom;

    expect([...beside("m1"), ...beside("m5")]).toEqual([true, true, true, true]);
    expect(["m2", "m3"].map(t => shown(t))).toEqual([0, 0]);
    const gaps = [under("m3", "m4"), under("m5", "m6")].map(t => Math.round(t));
    expect(gaps).toEqual([gaps[1], gaps[1]]);
  });

  it("puts the text gap from a running reply's name row to the picture it starts with, as to a text, and the part gap from the picture's name to the text after it", async () => {
    const picture = new MessageDetail(0, DetailKind.Note, "Generated image (completed): trail-map.png",
      { itemType: "imageGeneration", status: "completed", savedPath: "trail-map.png", revisedPrompt: "A trail map", failure: null, imageData: null,
        mediaType: "image/png", storedPath: "D:\\TeamRun\\images\\m3-0.png" }, OtherChatsFeed.at(1));
    const words = new MessageDetail(1, DetailKind.Text, "Here is the first draft of the trail map. I'm adding the legend now.", null, OtherChatsFeed.at(1));
    feed.set(Resources.emptyRepliesSetting, ["."]).reply("The route is ready.", 0).own("Draw the trail map.", 0).replyWith([picture, words, step], 1, MessageStatus.Running);
    feed.context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("m3-0.png", "image/png", 4, ImagePixels.png(320, 180, "teal")).toJson());
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("[data-message-id=m3] .nol-teamrun-image-frame img")).toHaveLength(1));
    const header = (messageId: string): number => VisibleText.edgesOf(Required.of(rowOf(messageId).querySelector<HTMLElement>(".nol-message-header .nol-message-time"))).baseline;
    const first = VisibleText.edgesOf(Required.of(feed.all("[data-message-id=m1] .nol-markdown-paragraph")[0]));
    const frame = Required.of(rowOf("m3").querySelector(".nol-teamrun-image-frame")).getBoundingClientRect();
    const caption = VisibleText.edgesOf(Required.of(rowOf("m3").querySelector<HTMLElement>(".nol-teamrun-image-caption")));
    const text = VisibleText.edgesOf(Required.of(feed.all("[data-message-id=m3] .nol-markdown-paragraph")[0]));

    expect(frame.top - header("m3")).toBeCloseTo(first.capitals - header("m1"), 0);
    expect(text.capitals - caption.baseline).toBeCloseTo(AppearanceFixture.measureLook("space-4") + AppearanceFixture.measureLook("space-1"), 0);
  });

  it("puts the text gap from a reply's name row to the plan it starts with, as to a text", async () => {
    const plan = new MessageDetail(0, DetailKind.Plan, "Compare the trails",
      new ReplyPlan([new PlanStep("Read both counters", PlanStepStatus.Completed, null)], null).toJson(), OtherChatsFeed.at(1));
    await feed.reply("The route is ready.", 0).own("Plan the comparison.", 0).replyWith([plan], 1).openAsync();
    await Wait.until(() => expect(feed.all("[data-message-id=m3] .reply-plan")).toHaveLength(1));
    const header = (messageId: string): number => VisibleText.edgesOf(Required.of(rowOf(messageId).querySelector<HTMLElement>(".nol-message-header .nol-message-time"))).baseline;
    const first = VisibleText.edgesOf(Required.of(feed.all("[data-message-id=m1] .nol-markdown-paragraph")[0]));
    const card = Required.of(rowOf("m3").querySelector(".reply-plan")).getBoundingClientRect();

    expect(card.top - header("m3")).toBeCloseTo(first.capitals - header("m1"), 0);
  });

  it("starts the letters of the live step a running reply starts with where a text's capitals would start under its name row, a rem under the name row's time", async () => {
    const running = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, OtherChatsFeed.at(1));
    await feed.reply("The route is ready.", 0).own("Run the tests.", 0).replyWith([running], 1, MessageStatus.Running).openAsync();
    await Wait.until(() => expect(rowOf("m3").querySelectorAll(".nol-message-part-line")).toHaveLength(1));
    const header = (messageId: string): number => VisibleText.edgesOf(Required.of(rowOf(messageId).querySelector<HTMLElement>(".nol-message-header .nol-message-time"))).baseline;
    const first = VisibleText.edgesOf(Required.of(feed.all("[data-message-id=m1] .nol-markdown-paragraph")[0]));
    const row = VisibleText.edgesOf(Required.of(rowOf("m3").querySelector<HTMLElement>(".nol-message-part-line .activity-step-title")));
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

    expect(row.capitals - header("m3")).toBeCloseTo(first.capitals - header("m1"), 0);
    expect((row.capitals - header("m3")) / rem).toBeCloseTo(1, 1);
  });

  it("puts a running reply's step row under its text where the finished step's row stands under a finished reply's text", async () => {
    const words = (minute: number): MessageDetail => new MessageDetail(0, DetailKind.Text, "Here is the first draft of the trail map. I'm adding the legend now.", null,
      OtherChatsFeed.at(minute));
    const ran = new MessageDetail(1, DetailKind.Command, "> npm test\n12 passing", { tool: "Bash", toolUseId: "b1", output: "12 passing" }, OtherChatsFeed.at(1));
    const running = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, OtherChatsFeed.at(3));
    await feed.own("Draw the trail map.", 0).replyWith([words(1), ran], 1).own("Draw it again.", 2).replyWith([words(3), running], 3, MessageStatus.Running).openAsync();
    await Wait.until(() => expect(rowOf("m4").querySelectorAll(".nol-message-part-line .activity-step-title")).toHaveLength(1));
    const below = (messageId: string, selector: string): number => {
      const text = VisibleText.edgesOf(Required.of(feed.all(`[data-message-id=${messageId}] .nol-markdown-paragraph`)[0]));
      const row = Required.of(rowOf(messageId).querySelector(selector)).getBoundingClientRect();
      return row.top + row.height / 2 - text.baseline;
    };

    expect(below("m4", ".activity-step-title")).toBeCloseTo(below("m2", ".run-toggle .run-text"), 0);
  });

  it("stands a line of chats that sent no reply the part gap under the reply's text, closed and opened, and opening it moves and covers none of the text", async () => {
    const chats = ["c2", "c3", "c4"].map(t => ({ wakeChatId: t, count: 1, wakeEnd: "lost" }));
    await feed.replyWith([SampleData.detail(0, DetailKind.Text, "I asked Bob, Alice and Carol.")], 0).woken([], 1, [], { wakeChats: chats })
      .woken([], 2, [], { wakeChats: chats }).openAsync();
    await feed.scrollToEndAsync();
    const paragraph = (): HTMLElement => Required.of(feed.all("[data-message-id=m1] .nol-markdown-paragraph")[0]);
    const gap = (): number => VisibleText.edgesOf(Required.of(feed.all("nol-teamrun-work-line .sent-toggle")[0])).capitals - VisibleText.edgesOf(paragraph()).baseline;
    const covers = (): boolean => {
      const { left } = paragraph().getBoundingClientRect();
      return document.elementFromPoint(left + 2, VisibleText.edgesOf(paragraph()).baseline - 1)?.closest("nol-teamrun-work-line") !== null;
    };
    const closedGap = gap();
    const closedCapitals = VisibleText.edgesOf(paragraph()).capitals;
    const closedCovers = covers();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all("nol-teamrun-work-line .work-entry")).toHaveLength(2));
    const part = AppearanceFixture.measureLook("space-4") + AppearanceFixture.measureLook("space-1");

    expect([closedGap, gap()].map(t => Math.round(Math.abs(t - part)))).toEqual([0, 0]);
    expect([VisibleText.edgesOf(paragraph()).capitals - closedCapitals, closedCovers, covers()]).toEqual([0, false, false]);
  });

  it("puts the next message the same gap under the joined replies' last line with the footer shown Always as under a reply on its own, with their buttons on the first reply's name row", async () => {
    await joined().own("Thanks.", 4).reply("You're welcome.", 5).own("Bye.", 6).set(Resources.messageFooterSetting, Resources.messageFooterAlways).openAsync();
    await expectShownAsync("m1", "1");
    const under = (messageId: string, next: string): number =>
      rowOf(next).getBoundingClientRect().top - VisibleText.edgesOf(Required.of(feed.all(`[data-message-id=${messageId}] .nol-markdown-paragraph`).at(-1))).baseline;

    const gaps = [under("m3", "m4"), under("m5", "m6")].map(t => Math.round(t));
    expect(gaps).toEqual([gaps[1], gaps[1]]);
  });

  it("puts the same visible gap between the last line of a reply and the next reply's first as between two paragraphs of one reply", async () => {
    await feed.reply("The build passed.\n\nThe docs are live.", 1).reply("Bob fixed the link.", 2).reply("Nothing is left.", 3).openAsync();
    const edges = feed.all("[data-message-id]:not([data-message-id=m0]) .nol-markdown-paragraph").map(t => VisibleText.edgesOf(t));
    const gaps = edges.slice(1).map((t, index) => t.capitals - Required.of(edges[index]).baseline);

    expect(gaps).toHaveLength(3);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThan(15);
      expect(gap).toBeLessThan(17);
    }
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1);
  });

  it("puts the same visible gap above and below the line of an ended background command, before a text or a step, under a reply or a header", async () => {
    const ran = new MessageDetail(1, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    await feed.reply(texts[0], 1).taskWake(texts[1], 2).taskWake(texts[2], 3, "m0", [ran]).own("Thanks.", 4).taskWake("It's out.", 5, "m6").openAsync();
    const place = (row: HTMLElement): Element | null => row.closest("[data-message-id]");
    const parts = feed.all("[data-message-id]:not([data-message-id=m0], [data-message-id=m6]) :is(.nol-message-author, .wake-line .fold-text, .run-text, .nol-markdown-paragraph)");
    const edges = parts.map(t => VisibleText.edgesOf(t));
    const gaps = parts.slice(1).map((t, index) => new LineGap(
      `${Required.of(parts[index]).className} to ${t.className}${place(t) === place(Required.of(parts[index])) ? "" : " of the next reply"}`,
      Required.of(edges[index + 1]).capitals - Required.of(edges[index]).baseline)).filter(t => t.between.includes("fold-text"));

    expect(gaps.map(t => t.between)).toEqual(["nol-markdown-paragraph to fold-text of the next reply", "fold-text to nol-markdown-paragraph",
      "nol-markdown-paragraph to fold-text of the next reply", "fold-text to run-text", "nol-message-author to fold-text", "fold-text to nol-markdown-paragraph"]);
    const below = gaps.filter(t => t.between.startsWith("fold-text"));
    expect(below.filter(t => t.size <= 15.5 || t.size >= 17)).toEqual([]);
    expect(gaps.filter(t => !below.includes(t) && (t.size <= 15 || t.size >= 17))).toEqual([]);
    expect(Math.max(...below.map(t => t.size)) - Math.min(...below.map(t => t.size))).toBeLessThan(1);
  });

  it("starts a new set of buttons at a reply that failed, on its name row with the next reply that shares it, and at one ten minutes on", async () => {
    await feed.reply(texts[0], 1).replyWith([SampleData.detail(0, DetailKind.Text, "It broke.")], 2, MessageStatus.Failed).reply(texts[1], 3).reply(texts[2], 20)
      .openAsync();

    expect(copying()).toEqual(["m0", "m1", "m2", "m4"]);
    expect(await copiedAsync("m2")).toEqual([`It broke.\n\n${texts[1]}`]);
  });

  it("keeps the reply above a line from another chat its own buttons, and puts the buttons of the reply under the line at the end of the line's row", async () => {
    await feed.reply(texts[0], 1).from("Bob", "Is it out?", 2).reply(texts[1], 3).openAsync();
    const own = copying();
    const line = Required.of(feed.all(".sent-toggle")[0]);

    expect(own).toEqual(["m0", "m1"]);
    expect([".work-copy", ".work-stats"].map(t => feed.all(`nol-teamrun-work-line ${t}`).length)).toEqual([1, 1]);
    expect(footerOf("m1").getBoundingClientRect().bottom).toBeLessThanOrEqual(line.getBoundingClientRect().top + 0.5);
  });

  it("joins the replies under a line of this chat's own work to that line with no row of their own, and puts their buttons at the end of the line's row, whose Copy takes only the replies below it", async () => {
    ["One.", "Two.", "Three."].forEach((text, index) => feed.reply(text, index + 1));
    feed.claudeWake(String.empty, 4);
    await ["Four.", "Five.", "Six."].reduce((all, text, index) => all.reply(text, index + 5), feed).openAsync();
    const writer = clipboard();
    const below = ["m5", "m6", "m7"].map(id => [rowOf(id).classList.contains("in-work-line"), rowOf(id).querySelectorAll(".nol-message-copy, .stats-button").length]);
    const headers = ["m6", "m7"].map(id => rowOf(id).querySelectorAll(".nol-message-header").length);
    const tools = [".work-copy", ".work-stats"].map(t => feed.all(`nol-teamrun-work-line ${t}`).length);
    Required.of(feed.all("nol-teamrun-work-line .work-copy")[0]).click();
    await Wait.until(() => expect(writer.texts).toHaveLength(1));
    const fromLine = [...writer.texts];

    expect(copying()).toEqual(["m0", "m1"]);
    expect(below).toEqual([[true, 0], [false, 0], [false, 0]]);
    expect(headers).toEqual([0, 0]);
    expect(tools).toEqual([1, 1]);
    expect(fromLine).toEqual(["Four.\n\nFive.\n\nSix."]);
  });

  it("stops a reply still written after the first reply under a line of this chat's own work has ended, from the one Stop on the line's row", async () => {
    ["One.", "Two.", "Three."].forEach((text, index) => feed.reply(text, index + 1));
    await feed.claudeWake(String.empty, 4).reply("Four.", 5).openAsync();
    await feed.putAsync(6, "m0", [step], MessageStatus.Running, 6);
    await Wait.until(() => expect(feed.all(":is(.work-stop, .cancel)")).toHaveLength(1));
    const stops = [feed.all("nol-teamrun-work-line .work-stop").length, rowOf("m6").querySelectorAll(".nol-message-header").length];
    await feed.clickAsync(".work-stop");

    expect(stops).toEqual([1, 0]);
    expect(feed.context.parametersOf(MethodName.MessageCancel)).toEqual({ messageId: "m6" });
  });

  it("puts each set of buttons beside its row's time: a group's on its name row, and the replies' under each line from another chat, also one to the person that starts with a step, on that line's row, and moves nothing as the pointer comes to each", async () => {
    const steps = [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, OtherChatsFeed.at(3)), SampleData.detail(1, DetailKind.Text, "Second.")];
    await feed.reply(texts[0], 1).reply(texts[1], 1).from("Bob", "More?", 2).reply(texts[2], 2).from("Carol", "Also?", 3).put(6, "m0", steps, MessageStatus.Completed, 3)
      .openAsync();
    await Wait.until(() => expect(rowOf("m6").querySelectorAll(".nol-markdown-paragraph")).toHaveLength(1));
    const lines = feed.all("nol-teamrun-work-line");
    const sets = (): DOMRect[][] => [
      [".nol-message-header .nol-message-time", ".nol-message-copy", ".stats-button"].map(t => Required.of(rowOf("m1").querySelector(t)).getBoundingClientRect()),
      ...lines.map(line => [".work-time", ".work-copy", ".work-stats"].map(t => Required.of(line.querySelector(t)).getBoundingClientRect()))
    ];
    const beside = (set: DOMRect[]): boolean[] => {
      const [time, ...tools] = set;
      return tools.map(t => t.top < Required.of(time).bottom && t.bottom > Required.of(time).top && t.left >= Required.of(time).right);
    };
    const spots = (): number[][] => [places(), ...sets().map(t => t.flatMap(u => [u.top, u.left]))];
    const rested = spots();
    const seen: number[][][] = [];
    for (const id of ["m1", "m4", "m6"]) {
      await userEvent.hover(Required.of(rowOf(id).querySelector(".nol-markdown-paragraph")));
      await feed.view.settleAsync();
      seen.push(spots());
    }

    expect(sets().map(t => beside(t))).toEqual([[true, true], [true, true], [true, true]]);
    expect(["m2", "m4", "m6"].map(id => rowOf(id).querySelectorAll(".nol-message-copy, .stats-button").length)).toEqual([0, 0, 0]);
    expect(seen).toEqual([rested, rested, rested]);
  });

  it("gives a reply to the person that starts with a step under another chat's line no row of its own: its time joins the line's range, its buttons stand at the end of the line's row, and nothing moves on hover",
    async () => {
    const steps = [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, OtherChatsFeed.at(3)), SampleData.detail(1, DetailKind.Text, texts[1])];
    await feed.reply(texts[0], 1).from("Bob", "More?", 2).put(3, "m0", steps, MessageStatus.Completed, 3).openAsync();
    const line = Required.of(feed.all("nol-teamrun-work-line")[0]);
    const boxes = (): DOMRect[] => [".work-time", ".work-copy", ".work-stats"].map(t => Required.of(line.querySelector(t)).getBoundingClientRect());
    const spots = (): number[][] => [places(), boxes().flatMap(t => [t.top, t.left])];
    await userEvent.hover(Required.of(rowOf("m0").querySelector(".nol-markdown-paragraph")));
    const rested = spots();
    const stepsShown = (): number => feed.all("[data-message-id=m3] .run-toggle").length;
    const closed = stepsShown();
    await userEvent.hover(Required.of(rowOf("m3").querySelector(".nol-markdown-paragraph")));
    await Wait.until(() => expect(getComputedStyle(Required.of(line.querySelector(".work-tools"))).opacity).toBe("1"));
    const hovered = spots();
    const [time, copy, stats] = boxes();
    await feed.clickAsync(".work-open");

    expect([rowOf("m3").classList.contains("in-work-line"), rowOf("m3").querySelector(".nol-message-header")?.checkVisibility()]).toEqual([true, false]);
    expect(line.querySelector(".work-time")?.textContent).toContain("2\u201312:03");
    expect(hovered).toEqual(rested);
    expect(Required.of(time).right <= Required.of(copy).left && Required.of(copy).right <= Required.of(stats).left).toBe(true);
    expect(rowOf("m3").querySelectorAll(".nol-message-copy, .stats-button")).toHaveLength(0);
    expect([closed, stepsShown()]).toEqual([1, 1]);
  });

  it("keeps a joined line's controls still on hover while the task count stays on the name row", async () => {
    const task = new BackgroundTask("b1", "c1", "m3", "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(3), null, "");
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task]));
    await feed.reply(texts[0], 1).from("Bob", "More?", 2)
      .put(3, "m2", OrderedSteps.ran(0, "Run tests", 3), MessageStatus.Running, 3)
      .from("Carol", "Third.", 4).reply("All done.", 4).openAsync();
    const chip = ".nol-message-header .nol-teamrun-running-tasks";
    await Wait.until(() => expect(feed.shownTexts(chip)).toEqual(["1 task running"]));
    const line = Required.of(feed.all("nol-teamrun-work-line")[0]);
    const part = (selector: string): HTMLElement => Required.of(line.querySelector<HTMLElement>(selector));
    const boxes = (): DOMRect[] => [Required.of(feed.all(chip)[0]), part(".sent-chevron"), part(".work-copy"), part(".work-stats"), part(".work-stop")]
      .map(t => t.getBoundingClientRect());
    for (const width of ["1100px", "440px"]) {
      feed.view.element().style.width = width;
      await userEvent.hover(Required.of(rowOf("m0").querySelector(".nol-markdown-paragraph")));
      await feed.view.settleAsync();
      const before = boxes();
      await userEvent.hover(part(".work-copy"));
      expect(boxes()).toEqual(before);
      expect(part(".work-stats").getBoundingClientRect().right + parseFloat(getComputedStyle(part(".work-live")).columnGap))
        .toBeCloseTo(part(".work-stop").getBoundingClientRect().left, 1);
    }
  });

  it.each([13, 18])("keeps the running dot beside the joined line's arrow at message size %i, including on hover", async size => {
    SizedChat.paint(TextSizeCase.default.withMessage(size));
    try {
      feed.view.element().style.width = "1100px";
      await feed.reply(texts[0], 1).from("Bob", "More?", 2)
        .put(3, "m0", OrderedSteps.ran(0, "Run tests", 3), MessageStatus.Running, 3).openAsync();
      feed.context.emit(EventName.ReplyCompactionStarted, new MessageIdParams("m3").toJson());
      await feed.view.settleAsync();
      const line = Required.of(feed.all("nol-teamrun-work-line")[0]);
      const part = (selector: string): HTMLElement => Required.of(line.querySelector<HTMLElement>(selector));
      const boxes = (): DOMRect[] => [".work-time", ".sent-chevron", ".work-dot", ".work-live .work-words", ".work-stop"]
        .map(t => part(t).getBoundingClientRect());
      const away = Required.of(rowOf("m0").querySelector(".nol-markdown-paragraph"));
      await userEvent.hover(away);
      const before = boxes();
      await userEvent.hover(part(".work-live .work-words"));
      expect(line.matches(":hover")).toBe(true);
      expect(line.querySelectorAll(".work-copy, .work-stats")).toHaveLength(0);
      expect(boxes()).toEqual(before);
      await userEvent.hover(away);
      expect(boxes()).toEqual(before);
      expect(DotGap.ofRem(part(".sent-chevron"), part(".work-dot").getBoundingClientRect().left)).toBeCloseTo(DotGap.rems * size / 13, 2);
    }
    finally {
      SizedChat.paint(TextSizeCase.default);
    }
  });

  it("shows the work and the one Stop of a running reply to the person under another chat's line on the line's row", async () => {
    await feed.reply(texts[0], 1).from("Bob", "More?", 2)
      .put(3, "m0", [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, OtherChatsFeed.at(3))], MessageStatus.Running, 3).openAsync();
    const line = Required.of(feed.all("nol-teamrun-work-line")[0]);

    expect([line.querySelectorAll(".work-live .work-words").length, line.querySelectorAll(".work-stop").length, feed.all(".cancel").length, rowOf("m3").classList.contains("in-work-line")])
      .toEqual([1, 1, 0, true]);
    feed.context.answer(MethodName.MessageCancel, () => new Promise(() => undefined));
    Required.of(line.querySelector<HTMLElement>(".work-stop")).click();
    await feed.view.settleAsync();
    expect(feed.context.allParametersOf(MethodName.MessageCancel)).toEqual([{ messageId: "m3" }]);
  });

  it("puts the part gap from the text above to the step a running joined reply starts with, as in a reply on its own", async () => {
    const running = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, OtherChatsFeed.at(2));
    await feed.reply(texts[0], 1).put(2, "m0", [running], MessageStatus.Running, 2).openAsync();
    await Wait.until(() => expect(rowOf("m2").querySelectorAll(".nol-message-part-line")).toHaveLength(1));
    const text = VisibleText.edgesOf(Required.of(feed.all("[data-message-id=m1] .nol-markdown-paragraph")[0]));
    const row = Required.of(rowOf("m2").querySelector(".nol-message-part-line")).getBoundingClientRect();

    expect(row.top - text.baseline).toBeCloseTo(AppearanceFixture.measureLook("space-4") + AppearanceFixture.measureLook("space-1"), 0);
  });

  it("stands every line the same 1.25rem under the text above it: an ended command's with no reply, another chat's, one right after a reply under another line, and one under joined replies", async () => {
    await feed.reply(texts[0], 1).claudeWake(String.empty, 2).own("And now?", 3).reply(texts[1], 4).from("Bob", "More?", 5).reply(texts[2], 6).claudeWake(String.empty, 7).reply("Done.", 8)
      .own("Go on.", 9).reply(texts[0], 10).reply(texts[1], 11).claudeWake(String.empty, 12)
      .own("And then?", 13).reply(texts[0], 14).reply(texts[1], 15).from("Bob", "More?", 16).reply(texts[2], 17).claudeWake(String.empty, 18).openAsync();
    const gaps = feed.all("nol-teamrun-work-line .sent-toggle").map(line => {
      const above = Required.of(feed.all(".nol-markdown-paragraph").findLast(t => (t.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0));
      return VisibleText.edgesOf(line).capitals - VisibleText.edgesOf(above).baseline;
    });

    expect(gaps.map(t => Math.round(Math.abs(t - AppearanceFixture.measureLook("space-4") - AppearanceFixture.measureLook("space-1"))))).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("reads the rest of a joined reply's long text before Copy takes all the replies' texts", async () => {
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange("The build passed on all systems.", 32, true).toJson());
    const clipped = new MessageDetail(0, DetailKind.Text, "The build", null, SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["text"]), 32)]);
    await feed.replyWith([clipped], 1).reply(texts[1], 2).openAsync();

    expect(await copiedAsync("m1")).toEqual([`The build passed on all systems.\n\n${texts[1]}`]);
  });

  it("shows the one row of buttons while the pointer is over any of the replies, hides it when the pointer leaves, and moves no text", async () => {
    await joined().own("Thanks.", 4).openAsync();
    const rested = places();
    await userEvent.hover(Required.of(rowOf("m4").querySelector(".nol-markdown-paragraph")));
    await expectShownAsync("m1", "0");

    for (const id of ["m1", "m2", "m3"]) {
      await userEvent.hover(Required.of(rowOf(id).querySelector(".nol-markdown-paragraph")));
      await expectShownAsync("m1", "1");
      expect(places()).toEqual(rested);
    }
    await userEvent.unhover(Required.of(feed.view.viewport()));

    await expectShownAsync("m1", "0");
  });

  it("shows the one set of buttons while the keyboard is in any of the replies, and reaches them from there", async () => {
    await feed.reply(texts[0], 1).replyWithStep(texts[1], 2).own("Thanks.", 3).openAsync();
    await userEvent.hover(Required.of(rowOf("m3").querySelector(".nol-markdown-paragraph")));
    await expectShownAsync("m1", "0");

    Required.of(rowOf("m2").querySelector<HTMLElement>(".run-toggle")).focus();
    await expectShownAsync("m1", "1");
    await userEvent.tab({ shift: true });
    const reached = focusedButton();
    Required.of(document.activeElement instanceof HTMLElement ? document.activeElement : null).blur();

    expect(reached).toBe("Show stats in m1");
    await expectShownAsync("m1", "0");
  });

  it("keeps the one row of buttons in sight with the footer shown Always", async () => {
    await joined().set(Resources.messageFooterSetting, Resources.messageFooterAlways).openAsync();

    await expectShownAsync("m1", "1");
    expect(feed.all(".nol-message-footer .nol-message-copy").map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"])).toEqual(["m0", "m1"]);
  });

  it("opens the replies' totals from the one Show stats, with a line for each reply under them", async () => {
    await joined().openAsync();
    Required.of(footerOf("m1").querySelector<HTMLElement>(".stats-button")).click();

    await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats .stats-replies-title")?.textContent).toBe("3 replies"));
    expect(document.querySelectorAll("nol-teamrun-reply-stats .stats-replies .stats-row")).toHaveLength(3);
  });

  it("leaves a background task's reply that had nothing to say on its own line, out of how long the joined replies worked on their name row, their totals and Copy", async () => {
    await feed.reply(texts[0], 1).openAsync();
    await feed.putAsync(2, "m1", [woke], MessageStatus.Completed, 2);
    await feed.putAsync(3, "m1", [woke, new MessageDetail(1, DetailKind.Command, step.text, step.payload, SampleData.timestamp),
      SampleData.detail(2, DetailKind.Text, texts[1])], MessageStatus.Completed, 3);
    const worked = rowOf("m1").querySelector(".nol-message-header")?.textContent;
    Required.of(footerOf("m1").querySelector<HTMLElement>(".stats-button")).click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats .stats-replies-title")?.textContent).toBe("2 replies"));
    const figures = document.querySelector("nol-teamrun-reply-stats")?.textContent;
    const quiet = [...document.querySelectorAll("nol-teamrun-reply-stats .stats-replies dd")].map(t => t.textContent.startsWith(Resources.quietReplyLabel));

    expect(rowOf("m3").querySelectorAll(".nol-message-copy, .stats-button")).toHaveLength(0);
    expect(worked).toContain("Worked for 2s");
    expect(figures).toContain("Time worked2s");
    expect(quiet).toEqual([false, false]);
    expect(await copiedAsync("m1")).toEqual([`${texts[0]}\n\n${texts[1]}`]);
  });

  it("keeps a background task's reply that had nothing to say on a line of its own, named by the command whose end woke it", async () => {
    await feed.reply(texts[0], 1).openAsync();
    await feed.putAsync(2, "m1", [new MessageDetail(0, DetailKind.Note, woke.text, { source: "wake", command: "npm run build" }, SampleData.timestamp)],
      MessageStatus.Completed, 2);
    await feed.clickAsync("nol-teamrun-work-line .work-open");

    await Wait.until(() => expect(feed.all("nol-teamrun-work-line .work-text[data-entry='m2:ended']").map(t => t.textContent.trim()))
      .toEqual(["npm run build · Finished"]));
  });

  it.each([
    new BackgroundCase("adds up the work of each", [91, 141], Resources.formatDuration(50_000)),
    new BackgroundCase("counts work that ran at the same time once", [181, 191], Resources.formatDuration(130_000)),
    new BackgroundCase("counts work that ended before the earlier reply's once", [181, 151], Resources.formatDuration(120_000)),
    new BackgroundCase("counts the work of a reply that ended before the one above it", [170, 151], Resources.formatDuration(30_000), [120, 1]),
    new BackgroundCase("says nothing while some still runs", [null, 141], null),
    new BackgroundCase("says nothing of work that ended with its reply", [61, 121], null)
  ])("shows one time in background for the replies it counts, and $name", async ({ ends, shown, lasts }) => {
    const at = (seconds: number): string => new Date(Date.parse(feed.messageAt(0).createdAt) + seconds * 1_000).toISOString();
    const tasks = ends.map((end, index) => new BackgroundTask(`b${index}`, "c1", `m${index + 1}`, "codex", "npm test",
      Object.isNull(end) ? BackgroundTaskStatus.Running : BackgroundTaskStatus.Completed, Object.isNull(end) ? null : 0, at(60), Object.isNull(end) ? null : at(end), ""));
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
    await feed.replyFor(texts[0], 1, lasts[0]).replyFor(texts[1], 2, lasts[1]).openAsync();
    await openStatsAsync("m1");
    const row = [...document.querySelectorAll("nol-teamrun-reply-stats .stats-row")].find(t => t.textContent.includes(Resources.timeInBackgroundLabel));

    expect(statsPanel()?.querySelector(".stats-replies-title")?.textContent).toBe("2 replies");
    expect(row?.querySelector("dd")?.textContent ?? null).toBe(shown);
  });

  it("says the last of the replies is retrying on the name row they share", async () => {
    await feed.reply(texts[0], 1).openAsync();
    await feed.putAsync(2, "m0", [step], MessageStatus.Running, 2);
    feed.context.emit(EventName.ReplyRetrying, new ReplyRetryingPayload("m2", 2, 10, "HTTP 529: overloaded").toJson());

    await Wait.until(() => expect(rowOf("m1").querySelector(".nol-message-header")?.textContent).toContain(Resources.formatRetrying(2, 10, "HTTP 529: overloaded")));
  });

  it.each([["no steps", false], ["steps of its own", true]])("opens a later reply's steps from the one Worked for on the name row the replies share, with only the last text shown and the first reply having %s", async (_, hasSteps) => {
    feed.set(Resources.showLastTextOnlySetting, true);
    await (hasSteps ? feed.replyWithStep(texts[0], 1) : feed.reply(texts[0], 1)).replyWithStep(texts[1], 2).openAsync();
    const toggles = feed.all(".activity-toggle");
    const runs = (): string[] => feed.all(".run-toggle").map(t => Required.of(t.closest<HTMLElement>("[data-message-id]")).dataset["messageId"] ?? "none");

    expect(toggles.map(t => Required.of(t.closest<HTMLElement>("[data-message-id]")).dataset["messageId"])).toEqual(["m1"]);
    expect(runs()).toEqual([]);
    Required.of(toggles[0]).click();
    await Wait.until(() => expect(runs()).toEqual(hasSteps ? ["m1", "m2"] : ["m2"]));
  });

  it("opens, closes and finds by search the steps of two replies and of the command's reply the second one started, all from the one Worked for on the name row they share, with only the last text shown", async () => {
    feed.set(Resources.showLastTextOnlySetting, true).replyWithStep(texts[0], 1).replyWithStep(texts[1], 2)
      .put(3, "m2", [woke, SampleData.detail(1, DetailKind.Text, "The linker needs a flag."), new MessageDetail(2, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp),
        SampleData.detail(3, DetailKind.Text, texts[2])], MessageStatus.Completed, 3);
    await feed.openAsync();
    const shown = (): string => `${ownersOf(".activity-toggle")}: ${[...new Set(ownersOf(".run-toggle").split(" "))].join(" ")}`;
    const seen = [shown()];
    for (const expected of ["m1: m1 m2 m3", "m1: none"]) {
      await feed.clickAsync(".activity-toggle");
      await Wait.until(() => expect(shown()).toBe(expected));
      seen.push(shown());
    }
    await feed.showAsync(3, "linker");
    await Wait.until(() => expect(shown()).toBe("m1: m1 m2 m3"));

    expect(seen).toEqual(["m1: none", "m1: m1 m2 m3", "m1: none"]);
  });

  it("opens the steps of a reply joined below a line of this chat's own work from the name row above the line, and with a search for its folded text, with only the last text shown", async () => {
    feed.set(Resources.showLastTextOnlySetting, true).reply("One.", 1).claudeWake(String.empty, 2).reply("Two.", 3)
      .replyWith([SampleData.detail(0, DetailKind.Text, "The linker needs a flag."), new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp),
        SampleData.detail(2, DetailKind.Text, "It builds.")], 4);
    await feed.openAsync();
    const open = (): number => rowOf("m4").querySelectorAll(".run-toggle").length;
    const seen = [open()];
    for (const count of [1, 0]) {
      await feed.clickAsync(".activity-toggle");
      await Wait.until(() => expect(open()).toBe(count));
      seen.push(open());
    }
    await feed.showAsync(4, "linker");
    await Wait.until(() => expect(open()).toBe(1));

    expect(feed.all(".activity-toggle").map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"])).toEqual(["m1"]);
    expect(seen).toEqual([0, 1, 0]);
  });

  it("reads the earlier replies of a run longer than a page, so that Copy on its first reply's name row takes them all", async () => {
    const said = Array.from({ length: 120 }, (_, index) => `Reply ${index + 1}.`);
    said.forEach((text, index) => feed.reply(text, index / 2 + 1));
    await feed.tallRows().openAsync();
    await feed.readsToAsync(1);
    await feed.showAsync(1, "Reply 1.");

    expect(await copiedAsync("m1")).toEqual([said.join("\n\n")]);
  });

  it("says what is counted and copied of a run longer than the rows the chat keeps, with its last reply as it changed", async () => {
    const said = Array.from({ length: Resources.historyHeldRows + 1 }, (_, index) => `Reply ${index + 1}.`);
    said.forEach((text, index) => feed.reply(text, index / 4 + 1));
    await feed.tallRows().openAsync();
    const first = said.length - Resources.joinedRepliesReach;
    await feed.readsToAsync(first);
    await feed.finishAsync(`m${said.length}`, "The last reply, changed.");
    feed.holdEarlier();
    await feed.showAsync(first, Required.of(said[first - 1]));
    await openStatsAsync(`m${first}`);

    expect(statsNotes()).toContain(Resources.tooManyRepliesNote);
    expect(await copiedAsync(`m${first}`)).toEqual([[...said.slice(first - 1, -1), "The last reply, changed."].join("\n\n")]);
  });

  it("reads a long run's earlier replies a whole page at a time, each row once, up to the rows it counts, and nothing more while its last reply changes",
    async () => {
      const said = Array.from({ length: 1_200 }, (_, index) => `Reply ${index + 1}.`);
      said.forEach((text, index) => feed.reply(text, index / 4 + 1));
      const first = said.length - Resources.joinedRepliesReach;
      await feed.tallRows().openAsync();
      await feed.readsToAsync(first);
      const reads = feed.longReads();
      const listed = feed.listReads().map(t => t.before);
      const pages = feed.context.count(MethodName.MessagePage);
      const history = Required.of(feed.view.store().historyOf("c1"));
      const excluded = [history.heldAt(first - 1)];
      for (const text of ["Still here.", "Reply 1200."])
        await feed.finishAsync("m1200", text);
      excluded.push(history.heldAt(first - 1));

      expect(reads).toHaveLength(2);
      expect(reads[0]?.rows).toBe(ProtocolResources.maximumPageSize);
      expect(reads[1]).toEqual(new EarlierRead(first, Required.of(reads[0]).start));
      expect(listed).toEqual([...new Set(listed)]);
      expect(feed.context.count(MethodName.MessagePage)).toBe(pages);
      expect(excluded).toEqual([null, null]);
    });

  it("holds no earlier replies of a run whose last reply was scrolled away before they came, and reads them once it's back", async () => {
    const said = Array.from({ length: 3_000 }, (_, index) => `Reply ${index + 1}.`);
    said.forEach((text, index) => feed.reply(text, index / 4 + 1));
    await feed.tallRows().holdEarlier(t => t.rows > Resources.messagePageSize).openAsync();
    const source = (): ConversationHistorySource => Required.of(feed.view.store().historyOf("c1"));
    await feed.scrollByAsync(-Required.of(feed.view.viewport()).scrollTop);
    await Wait.until(() => expect(source().heldAt(0)).not.toBeNull());
    await feed.readEarlierAsync();
    const away = source().heldAt(2_800);
    await feed.scrollToEndAsync();

    expect(away).toBeNull();
    await Wait.until(() => expect(source().heldAt(2_800)).not.toBeNull());
  });

  it("takes a page cut short as it comes, and reads nothing more once it reaches the run's start", async () => {
    const earlier = Array.from({ length: 200 }, (_, index) => `Earlier ${index + 1}.`);
    earlier.forEach((text, index) => feed.reply(text, index / 4 + 1));
    feed.own("Check it again.", 60);
    const said = Array.from({ length: 60 }, (_, index) => `Reply ${index + 1}.`);
    said.forEach((text, index) => feed.reply(text, index / 4 + 61));
    await feed.tallRows().shortenLongReads(20).openAsync();
    await feed.readsToAsync(earlier.length + 1);
    const read = feed.longReads().length;
    feed.holdEarlier();
    feed.view.list().reveal(earlier.length + 2, VirtualListAlign.Start);
    await feed.view.settleAsync();
    await showAsync(`m${earlier.length + 2}`);

    expect(read).toBe(1);
    expect(await copiedAsync(`m${earlier.length + 2}`)).toEqual([said.join("\n\n")]);
    expect(feed.longReads()).toHaveLength(1);
  });

  it("says the earlier replies aren't counted while they're read, and copies them all once they are, up to a line of this chat's own work that starts the next set", async () => {
    const said = Array.from({ length: 60 }, (_, index) => `Reply ${index + 1}.`);
    said.forEach((text, index) => feed.reply(text, index / 4 + 1));
    feed.claudeWake(String.empty, 16);
    const later = Array.from({ length: 29 }, (_, index) => `Reply ${index + 61}.`);
    later.forEach((text, index) => feed.reply(text, index / 4 + 17));
    await feed.holdEarlier().openAsync();
    const first = firstLoaded();
    feed.view.list().reveal(Number(first.slice(1)), VirtualListAlign.Start);
    await feed.view.settleAsync();
    await showAsync(first);
    await openStatsAsync(first);
    const notes = statsNotes();
    const label = footerOf(first).querySelector(".stats-button")?.getAttribute("aria-label");
    const copied = copiedAsync(first);
    await feed.readEarlierAsync();

    expect(notes).toContain(Resources.unreadRepliesNote);
    expect(label).toBe(Resources.showStatsLabel);
    expect(await copied).toEqual([said.join("\n\n")]);
    expect(statsNotes()).not.toContain(Resources.unreadRepliesNote);
  });

  it("copies nothing and keeps saying so when the earlier replies can't be read, then copies them all once they can", async () => {
    const said = Array.from({ length: 60 }, (_, index) => `Reply ${index + 1}.`);
    said.forEach((text, index) => feed.reply(text, index / 4 + 1));
    await feed.failEarlier().openAsync();
    const first = firstLoaded();
    await showAsync(first);
    const copy = Required.of(footerOf(first).querySelector<HTMLElement>(".nol-message-copy"));
    copy.click();
    await Wait.until(() => expect(copy.getAttribute("aria-busy")).toBeNull());
    await feed.view.settleAsync();
    const failed = [...clipboard().texts];
    await openStatsAsync(first);
    const notes = statsNotes();
    feed.allowEarlier();

    expect(failed).toEqual([]);
    expect(notes).toContain(Resources.unreadRepliesNote);
    expect(await copiedAsync(first)).toEqual([said.join("\n\n")]);
  });

  it("finds a long run's replies once for all its rows and works out their totals only for the row with the buttons, when the last one changes", async () => {
    const count = 30;
    for (let at = 1; at <= count; at++)
      feed.reply(`Reply ${at}.`, at);
    await feed.openAsync();
    const totals = vi.spyOn(UsageFormatterService.prototype, "groupStatsOf");
    const places = vi.spyOn(SourceRows.prototype, "shownBefore");
    await feed.finishAsync(`m${count}`, "All done.");
    const calls = [totals.mock.calls.length, places.mock.calls.length];
    vi.restoreAllMocks();

    expect(feed.messageIds().length).toBeGreaterThan(5);
    expect(calls[0]).toBe(1);
    expect(calls[1]).toBeLessThan(count * 6);
  });

  it("leaves the one row of buttons hidden while the pointer is over a message steered into one of the replies, which shows its own", async () => {
    await feed.reply(texts[0], 1).steer("Keep it short.", 2, "m1").reply(texts[1], 3).own("Thanks.", 4).openAsync();
    const steered = rowOf("m2");
    const copies = feed.all(".nol-message-copy");
    const kindOf = (copy: HTMLElement): string => steered.contains(copy) ? "steered" : rowOf("m4").contains(copy) ? "sent" : "replies";
    const seen = (): readonly string[] => copies.filter(t => t.isConnected && StepsPointer.isSeen(t)).map(kindOf);

    expect(rowOf("m1").contains(steered)).toBe(true);
    const hoverAsync = (id: string): Promise<void> => userEvent.hover(Required.of(rowOf(id).querySelector(".nol-markdown-paragraph")));
    const pointAtAsync = async (id: string, kind: string): Promise<void> => {
      await hoverAsync(id);
      await Wait.until(() => expect(seen()).toEqual([kind]));
    };
    await hoverAsync("m1");
    await pointAtAsync("m4", "sent");
    await pointAtAsync("m3", "replies");
    await pointAtAsync("m2", "steered");
    await pointAtAsync("m3", "replies");
  });

  it("shows no Copy or Show stats and moves no text above while a joined reply is written, with Stop on the group's name row, and puts the one set back there once it ends", async () => {
    const said = [step, SampleData.detail(1, DetailKind.Text, texts[2])];
    const seen = await playedAsync([
      momentOf("waiting", [], MessageStatus.Pending), momentOf("running empty", [], MessageStatus.Running), momentOf("running a step", [step], MessageStatus.Running),
      momentOf("writing", said, MessageStatus.Running), momentOf("ended", said, MessageStatus.Completed)
    ]);

    expect(seen).toEqual([
      "waiting: copy m0, stats none, stop m1, m1 0 px, m2 0 px", "running empty: copy m0, stats none, stop m1, m1 0 px, m2 0 px",
      "running a step: copy m0, stats none, stop m1, m1 0 px, m2 0 px", "writing: copy m0, stats none, stop m1, m1 0 px, m2 0 px",
      "ended: copy m0 m1, stats m1, stop none, m1 0 px, m2 0 px"
    ]);
  });

  it("keeps a joined reply asking for permission under the one header with Stop on its name row, gives the replies above their buttons back once it fails, moves no text above", async () => {
    const asked = new Approval("ap1", "m3", ApprovalKind.Command, "exec", "npm publish", null, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const seen = await playedAsync([
      momentOf("running", [step], MessageStatus.Running), momentOf("asking", [step], MessageStatus.AwaitingApproval, asked),
      momentOf("answered", [step], MessageStatus.Running, asked.withDecision("yes", SampleData.timestamp)), momentOf("failed", [step], MessageStatus.Failed)
    ]);

    expect(seen).toEqual([
      "running: copy m0, stats none, stop m1, m1 0 px, m2 0 px", "asking: copy m0, stats none, stop m1, m1 0 px, m2 0 px",
      "answered: copy m0, stats none, stop m1, m1 0 px, m2 0 px", "failed: copy m0 m1, stats m1 m3, stop none, m1 0 px, m2 0 px"
    ]);
  });

  it("keeps the focus on the group's name row as a reply joins, goes on and ends: on Stop for Copy, then on Copy again", async () => {
    await feed.reply(texts[0], 1).reply(texts[1], 2).openAsync();
    Required.of(footerOf("m1").querySelector<HTMLElement>(".nol-message-copy")).focus();
    const said = [SampleData.detail(0, DetailKind.Text, texts[2])];
    const focused: string[] = [];
    for (const moment of [momentOf("waiting", [], MessageStatus.Pending), momentOf("writing", said, MessageStatus.Running), momentOf("ended", said, MessageStatus.Completed)]) {
      await feed.playAsync(moment);
      focused.push(`${moment.name}: ${focusedButton()}`);
    }

    expect(focused).toEqual(["waiting: Stop in m1", "writing: Stop in m1", "ended: Copy in m1"]);
  });

  it("puts the focus on the group's Stop on its name row when its Copy goes as a reply joins", async () => {
    await feed.set(Resources.showLastTextOnlySetting, true).reply(texts[0], 1).openAsync();
    Required.of(footerOf("m1").querySelector<HTMLElement>(".nol-message-copy")).focus();
    await feed.playAsync(new ReplyMoment("running", 2, "m0", [step], MessageStatus.Running));

    expect(feed.all(".nol-message-footer .cancel")).toEqual([]);
    expect(focusedButton()).toBe("Stop in m1");
  });

  it("keeps an open Show stats panel open with the focus in it as a reply joins and ends, then counts that reply too, until the person closes it", async () => {
    await feed.reply(texts[0], 1).reply(texts[1], 2).openAsync();
    await openStatsAsync("m1");
    const said = [SampleData.detail(0, DetailKind.Text, texts[2])];
    const shown: string[] = [];
    for (const moment of [momentOf("waiting", [], MessageStatus.Pending), momentOf("writing", said, MessageStatus.Running), momentOf("ended", said, MessageStatus.Completed)]) {
      await feed.playAsync(moment);
      await Wait.until(() => expect(statsPanel()?.contains(document.activeElement)).toBe(true));
      shown.push(`${moment.name}: ${statsPanel()?.querySelector(".stats-replies-title")?.textContent}, opened in ${statsOwner()}`);
    }
    await userEvent.keyboard("{Escape}");
    await feed.view.settleAsync();

    expect(shown).toEqual(["waiting: 2 replies, opened in m1", "writing: 2 replies, opened in m1", "ended: 3 replies, opened in m1"]);
    expect(statsPanel()).toBeNull();
    expect(focusedButton()).toBe("Show stats in m1");
  });

  it("keeps an open Show stats panel on the group's name row with a joined reply asking for permission, and once it gets its own header", async () => {
    const asked = new Approval("ap1", "m3", ApprovalKind.Command, "exec", "npm publish", null, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);
    await feed.reply(texts[0], 1).reply(texts[1], 2).openAsync();
    await openStatsAsync("m1");
    for (const moment of [momentOf("running", [step], MessageStatus.Running), momentOf("asking", [step], MessageStatus.AwaitingApproval, asked),
      momentOf("answered", [step], MessageStatus.Running, asked.withDecision("yes", SampleData.timestamp)), momentOf("failed", [step], MessageStatus.Failed)]) {
      await feed.playAsync(moment);
      await Wait.until(() => expect(`${moment.name}: ${panelState()}`).toBe(`${moment.name}: 2 replies, opened in m1, 1 open, focus in the panel`));
    }
  });

  it("leaves the focus where the person clicks when that closes the Show stats panel", async () => {
    await feed.reply(texts[0], 1).reply(texts[1], 2).openAsync();
    await openStatsAsync("m1");
    await userEvent.click(Required.of(rowOf("m0").querySelector(".nol-markdown-paragraph")));
    await Wait.until(() => expect(statsPanel()).toBeNull());
    await feed.view.settleAsync();

    expect(document.activeElement?.matches(".stats-button")).toBe(false);
  });

  it("keeps the Show stats panel open when the person closes it and opens it again at once", async () => {
    await feed.reply(texts[0], 1).reply(texts[1], 2).openAsync();
    await openStatsAsync("m1");
    const button = Required.of(footerOf("m1").querySelector<HTMLElement>(".stats-button"));
    button.click();
    button.click();
    await feed.view.settleAsync();

    expect(panelState()).toBe("2 replies, opened in m1, 1 open, focus in the panel");
  });

  it("takes Show stats away and puts the focus on Stop when the person closes the panel while the joined reply is still written", async () => {
    await feed.reply(texts[0], 1).reply(texts[1], 2).openAsync();
    await openStatsAsync("m1");
    await feed.playAsync(momentOf("writing", [SampleData.detail(0, DetailKind.Text, texts[2])], MessageStatus.Running));
    await Wait.until(() => expect(statsPanel()?.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard("{Escape}");
    await feed.view.settleAsync();

    expect(statsPanel()).toBeNull();
    expect(feed.all(".stats-button")).toEqual([]);
    expect(focusedButton()).toBe("Stop in m1");
  });
});
