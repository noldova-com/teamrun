/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Approval, ApprovalKind, ApprovalStatus, DetailKind, MessageDetail, MessageIdParams, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { AnchoredPart } from "../../../fixtures/anchored-part.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { ReplyMoment } from "../../../fixtures/reply-moment.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with replies that change while a person reads", () => {
  const built = new MessageDetail(0, DetailKind.Command, "> npm run build\nBuilt.", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
  const told = SampleData.detail(1, DetailKind.Text, "The build is done.");
  const testing = new MessageDetail(2, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, SampleData.timestamp);
  const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
  const header = (): HTMLElement | undefined => feed.all("[data-message-id=m17] .nol-message-header")[0];
  const words = (): AnchoredPart => new AnchoredPart("words", () => feed.all("[data-message-id=m17] .name-text")[0], header);
  const stop = (): AnchoredPart => new AnchoredPart("stop", () => feed.all("[data-message-id=m17] .cancel")[0], header);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
    for (let minute = 0; minute < 8; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
  });

  afterEach(() => feed.release());

  it.each([
    ["every step folded, at the end", false, false], ["only the last text, at the end", true, false], ["every step folded, scrolled up", false, true],
    ["only the last text, scrolled up", true, true]
  ])("%s: an empty wake that joins, starts and ends keeps the running reply's step, words and Stop in place on its row, and moves no row for a person reading above",
    async (_, isLastTextOnly, isUp) => {
      await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
      await feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Running, 9);
      await feed.scrollToEndAsync();
      if (isUp)
        await feed.scrollByAsync(-250);
      const read = new WatchedPart("read", () => feed.all("[data-message-id=m15] .nol-markdown-view")[0]);
      const parts = isUp ? [read]
        : [new AnchoredPart("step", () => feed.all("[data-message-id=m17] .activity-step").at(-1), header), words(), stop(), new WatchedPart("text", header)];
      const moments = [
        await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke], MessageStatus.Pending, 9)),
        await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke], MessageStatus.Running, 9)),
        await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke], MessageStatus.Completed, 9))
      ];
      const ended = await PartShifts.duringAsync(feed.view, [read], () => feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Completed, 9));
      const still = isUp ? ["read 0 px"] : ["step 0 px", "words 0 px", "stop 0 px", "text 0 px"];

      expect(moments).toEqual([still, still, still]);
      if (isUp)
        expect(ended).toEqual(["read 0 px"]);
      expect(feed.messageIds()).not.toContain("m18");
    });

  it.each([["every step folded", false, false], ["only the last text", true, false], ["every step folded, after a note line", false, true],
    ["only the last text, after a note line", true, true]])(
    "%s: a wake that starts after the reply ended works on the reply's name row with a dot and Stop, and moves no row as it ends with nothing",
    async (_, isLastTextOnly, hasNote) => {
      await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
      await feed.putAsync(17, "m16", [built, told], MessageStatus.Completed, 9);
      if (hasNote)
        await feed.noted("wentAhead", "Later replies went ahead.", 9).receiveAsync();
      await feed.scrollToEndAsync();
      const next = hasNote ? 19 : 18;
      const parts = [new WatchedPart("line", () => feed.all("[data-message-id=m17] .name-work")[0]), new WatchedPart("text", header)];
      const started = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(next, "m17", [woke], MessageStatus.Running, 9));
      const marks = [feed.messageIds().at(-1), feed.all("[data-message-id=m17] .name-work .activity-dot").length, feed.all("[data-message-id=m17] .cancel").length,
        feed.all("nol-teamrun-work-line").length, feed.shownTexts("[data-message-id=m17] .name-work .name-text").map(t => t.startsWith(Resources.thinkingLabel))];
      const ended = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(next, "m17", [woke], MessageStatus.Completed, 9));

      expect([started, ended]).toEqual([1, 2].map(() => ["line 0 px", "text 0 px"]));
      expect(feed.all("[data-message-id=m17] .reply-note-line")).toHaveLength(hasNote ? 1 : 0);
      expect([marks, feed.messageIds().at(-1), feed.all(".activity-dot").length]).toEqual([["m17", 1, 1, 0, [true]], "m17", 0]);
    });

  it.each([
    ["every step folded, at the end", false, false], ["only the last text, at the end", true, false], ["every step folded, scrolled up", false, true],
    ["only the last text, scrolled up", true, true]
  ])("%s: a wake becomes a row with its text while the reply above it runs, and the reply's words and Stop keep their place on its row", async (_, isLastTextOnly, isUp) => {
    await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Running, 9);
    await feed.putAsync(18, "m17", [woke], MessageStatus.Running, 9);
    await feed.scrollToEndAsync();
    if (isUp)
      await feed.scrollByAsync(-250);
    const linting = new MessageDetail(1, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
    const linted = new MessageDetail(1, DetailKind.Command, "> npm run lint\nClean.", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
    const said = SampleData.detail(2, DetailKind.Text, "The code is clean.");
    const parts = isUp ? [new WatchedPart("read", () => feed.all("[data-message-id=m15] .nol-markdown-view")[0])] : [words(), stop()];
    const moments = [
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke, linting], MessageStatus.Running, 9)),
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke, linted, said], MessageStatus.Running, 9)),
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke, linted, said], MessageStatus.Completed, 9))
    ];

    expect(moments).toEqual([1, 2, 3].map(() => isUp ? ["read 0 px"] : ["words 0 px", "stop 0 px"]));
    expect(feed.messageIds().at(-1)).toBe("m18");
  });

  it.each([false, true].flatMap(isLastTextOnly => ["none", "waiting", "running empty", "running with a step", "ended empty", "ended with a text", "a note line",
    "ended with a text, then a note line"]
    .map((first): readonly [string, string, boolean] => [first, isLastTextOnly ? "only the last text" : "every step folded", isLastTextOnly]))
  )("with the first wake %s and %s, keeps the running reply's dot, words and Stop in place on its row through every state of a second wake, asking for a permission or not",
    async (first, _, isLastTextOnly) => {
      const asked = new Approval("ap1", "m17", ApprovalKind.Command, "exec", "npm test", null, SampleData.approval.options, ApprovalStatus.Pending, null,
        SampleData.timestamp, null);
      const reply = [built, told, testing];
      const asking = new ReplyMoment("asking", 17, "m16", reply, MessageStatus.AwaitingApproval, asked);
      const answered = new ReplyMoment("answered", 17, "m16", reply, MessageStatus.Running, asked.withDecision("yes", SampleData.timestamp));
      const before = ReplyMoment.wakesAt(18).filter(t => t.name === first || first.startsWith(`${t.name}, then`));
      await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
      await feed.putAsync(17, "m16", reply, MessageStatus.Running, 9);
      for (const moment of before)
        await feed.playAsync(moment);
      if (first.endsWith("note line"))
        await feed.noted("wentAhead", "Later replies went ahead.", 9).receiveAsync();
      await feed.scrollToEndAsync();
      const next = 18 + before.length + (first.endsWith("note line") ? 1 : 0);
      const wakes = [...ReplyMoment.wakesAt(next).slice(0, 3), ...ReplyMoment.wakesAt(next + 1).filter(t => t.name !== "ended empty")];
      const parts = [words(), stop()];
      const seen: string[] = [];
      for (const wake of wakes)
        for (const moment of [wake, asking, answered]) {
          const shifts = await PartShifts.duringAsync(feed.view, parts, () => feed.playAsync(moment));
          const marks = [".activity-dot", ".cancel", ".name-text"].map(t => feed.all(`[data-message-id=m17] ${t}`).length);
          const hasText = wake.details.some(t => t.kind === DetailKind.Text);
          const shown = [...shifts, ...marks, feed.messageIds().includes(`m${wake.sequence}`) === hasText].join(" | ");
          if (shown !== "words 0 px | stop 0 px | 1 | 1 | 1 | true")
            seen.push(`${wake.name}, ${moment.name}: ${shown}`);
        }

      expect(wakes).toHaveLength(7);
      expect(feed.all("nol-teamrun-history-message .reply-note-line")).toHaveLength(first === "a note line" || first.endsWith("note line") && !isLastTextOnly ? 1 : 0);
      expect(seen).toEqual([]);
    });

  it.each([["every step folded", false], ["only the last text", true]])("%s: each running reply's own Stop stops only that reply, and none stops one that waits",
    async (_, isLastTextOnly) => {
      const linting = new MessageDetail(1, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
      feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
      await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
      await feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Running, 9);
      await feed.putAsync(18, "m17", [woke, linting], MessageStatus.Running, 9);
      await feed.putAsync(19, "m17", [woke], MessageStatus.Pending, 9);
      await feed.scrollToEndAsync();
      const stops = feed.all("[data-message-id=m17] .cancel, .work-stop").length;
      const cancels = (): readonly string[] => feed.context.requests.filter(t => t.method === "teamrun.messageCancel")
        .map(t => MessageIdParams.fromJson(t.parameters).messageId);
      await feed.clickAsync("[data-message-id=m17] .cancel");
      const first = [...cancels()];
      await feed.clickAsync(".work-stop");

      expect([stops, first, cancels()]).toEqual([2, ["m17"], ["m17", "m18"]]);
    });

  it("with only the last text shown, keeps a running wake's step on a line of its own and off any row, and gives it a row with its text once it ends", async () => {
    await feed.set(Resources.showLastTextOnlySetting, true).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Running, 9);
    await feed.scrollToEndAsync();
    const step = new MessageDetail(1, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
    await feed.putAsync(18, "m17", [woke, step], MessageStatus.Running, 9);
    const working = [feed.all("[data-message-id=m18]").length, feed.all("nol-teamrun-line-work .work-words").map(t => t.textContent.trim())];
    await feed.putAsync(18, "m17", [woke, step, SampleData.detail(2, DetailKind.Text, "The code is clean.")], MessageStatus.Completed, 9);
    await Wait.until(() => expect(feed.all("[data-message-id=m18] .nol-markdown-view")
      .map(t => t.textContent.trim())).toEqual(["The code is clean."]), MarkdownWait.coldImport);

    expect([working, feed.all("nol-teamrun-line-work")]).toEqual([[0, ["Running a command…"]], []]);
  });

  it("gives a running empty wake no row but a line of its own, whether the reply it continues is loaded or not", async () => {
    await feed.own("Build it.", 9).openAsync();
    await feed.putAsync(17, "gone", [woke, told], MessageStatus.Completed, 9);
    await feed.putAsync(18, "gone", [woke], MessageStatus.Running, 9);
    const same = [feed.messageIds().at(-1), feed.all("nol-teamrun-line-work .work-dot").length];
    await feed.putAsync(18, "gone", [woke], MessageStatus.Completed, 9);
    await feed.putAsync(19, "lost", [woke], MessageStatus.Running, 9);

    expect([same, [feed.messageIds().at(-1), feed.all("nol-teamrun-line-work .work-dot").length]]).toEqual([["m17", 1], ["m17", 1]]);
  });

  it("with every text shown, stops a running empty wake from the one Stop of the joined replies above it, whose last reply started it", async () => {
    feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
    await feed.set(Resources.showLastTextOnlySetting, false).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told], MessageStatus.Completed, 9);
    await feed.putAsync(18, "m16", [SampleData.detail(0, DetailKind.Text, "The tests pass too.")], MessageStatus.Completed, 9);
    await feed.putAsync(19, "m18", [woke], MessageStatus.Running, 9);
    await feed.scrollToEndAsync();
    const stops = feed.all(".cancel, .work-stop").length;
    await feed.clickAsync(".cancel, .work-stop");

    expect([stops, feed.context.requests.filter(t => t.method === "teamrun.messageCancel").map(t => MessageIdParams.fromJson(t.parameters).messageId)])
      .toEqual([1, ["m19"]]);
  });

  it("keeps a line with a dot and Stop for an empty wake that a reply standing under a line from another chat started", async () => {
    feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
    await feed.own("Build it.", 9).put(17, "m16", [built, told], MessageStatus.Completed, 9).from("Bob", "Is it out?", 9)
      .put(19, "m18", [SampleData.detail(0, DetailKind.Text, "Yes, it's out.")], MessageStatus.Completed, 9).openAsync();
    const underLine = feed.all("nol-teamrun-history-message.in-work-line").map(t => t.dataset["messageId"]);
    await feed.putAsync(20, "m19", [woke], MessageStatus.Running, 9);
    await feed.scrollToEndAsync();
    const marks = [feed.all(".activity-dot, .work-dot").length, feed.all(".cancel, .work-stop").length];
    await feed.clickAsync(".cancel, .work-stop");

    expect([underLine, marks, feed.context.requests.filter(t => t.method === "teamrun.messageCancel").map(t => MessageIdParams.fromJson(t.parameters).messageId)])
      .toEqual([["m19"], [1, 1], ["m20"]]);
  });

  it("keeps the reply under a line from another chat and the one Stop of the empty wake it started when a note that later replies went ahead follows the wake", async () => {
    feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
    await feed.own("Build it.", 9).put(17, "m16", [built, told], MessageStatus.Completed, 9).from("Bob", "Is it out?", 9)
      .put(19, "m18", [SampleData.detail(0, DetailKind.Text, "Yes, it's out.")], MessageStatus.Completed, 9).put(20, "m19", [woke], MessageStatus.Running, 9)
      .noted("wentAhead", "Later replies went ahead.", 9).openAsync();
    await feed.scrollToEndAsync();
    const shown = [feed.messageIds().includes("m19"), feed.all("nol-teamrun-history-message.in-work-line").map(t => t.dataset["messageId"])];
    const stops = feed.all(".cancel, .work-stop").length;
    await feed.clickAsync(".cancel, .work-stop");

    expect([shown, stops, feed.context.requests.filter(t => t.method === "teamrun.messageCancel").map(t => MessageIdParams.fromJson(t.parameters).messageId)])
      .toEqual([[true, ["m19"]], 1, ["m20"]]);
  });

  it("draws a running empty wake, a note that later replies went ahead, and a reply to another chat's message after them, with the wake's one Stop", async () => {
    feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
    await feed.own("Build it.", 9).put(17, "m16", [built, told], MessageStatus.Completed, 9).put(18, "m17", [woke], MessageStatus.Running, 9)
      .noted("wentAhead", "Later replies went ahead.", 9).from("Bob", "Is it out?", 9)
      .put(21, "m20", [SampleData.detail(0, DetailKind.Text, "Yes, it's out.")], MessageStatus.Completed, 9).openAsync();
    await feed.scrollToEndAsync();
    const shown = feed.messageIds().includes("m21");
    const stops = feed.all(".cancel, .work-stop").length;
    await feed.clickAsync(".cancel, .work-stop");

    expect([shown, stops, feed.context.requests.filter(t => t.method === "teamrun.messageCancel").map(t => MessageIdParams.fromJson(t.parameters).messageId)])
      .toEqual([true, 1, ["m18"]]);
  });

  it("works on the name row of a reply to another chat's message that has a name row of its own, with no line of its own, and moves nothing as the wake ends", async () => {
    await feed.own("Build it.", 9).from("Bob", "Is it out?", 9).put(18, "m17", [SampleData.detail(0, DetailKind.Text, "Yes, it's out.")], MessageStatus.Completed, 9)
      .openAsync();
    await feed.scrollToEndAsync();
    const lines = feed.all("nol-teamrun-work-line").length;
    const parts = [new WatchedPart("text", () => feed.all("[data-message-id=m18] .nol-markdown-paragraph")[0])];
    const started = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(19, "m18", [woke], MessageStatus.Running, 9));
    const marks = [feed.all("nol-teamrun-work-line").length - lines, feed.all("[data-message-id=m18] .name-work .activity-dot").length];
    const ended = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(19, "m18", [woke], MessageStatus.Completed, 9));

    expect([marks, started, ended]).toEqual([[0, 1], ["text 0 px"], ["text 0 px"]]);
  });

  it("gives a running empty wake a line of its own when it continues an older reply, though a quiet wake from the reply above ended just before it", async () => {
    await feed.own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told], MessageStatus.Completed, 9);
    await feed.putAsync(18, "m17", [woke], MessageStatus.Completed, 9);
    await feed.putAsync(19, "m13", [woke], MessageStatus.Running, 9);

    expect([feed.all("nol-teamrun-line-work .work-words").map(t => t.textContent.trim()), feed.all("[data-message-id=m17] .name-work .activity-dot").length])
      .toEqual([[Resources.thinkingLabel], 0]);
  });

  it("gives an empty wake a line of its own while it runs under another teammate's words, and none once it ends", async () => {
    await feed.own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told], MessageStatus.Completed, 9);
    await feed.putAsync(18, "m13", [woke], MessageStatus.Running, 9);
    const running = [feed.messageIds().at(-1), feed.all("nol-teamrun-line-work .work-words").map(t => t.textContent.trim())];
    await feed.putAsync(18, "m13", [woke], MessageStatus.Completed, 9);

    expect([running, [feed.messageIds().at(-1), feed.all("nol-teamrun-line-work").length]]).toEqual([["m17", ["Thinking…"]], ["m17", 0]]);
  });
});
