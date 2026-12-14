/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Approval, ApprovalKind, ApprovalStatus, DetailKind, EventName, MessageDetail, MessageIdParams, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with replies that change while a person reads", () => {
  const built = new MessageDetail(0, DetailKind.Command, "> npm run build\nBuilt.", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
  const told = SampleData.detail(1, DetailKind.Text, "The build is done.");
  const testing = new MessageDetail(2, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b2" }, SampleData.timestamp);
  const woke = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
    for (let minute = 0; minute < 8; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
  });

  afterEach(() => feed.release());

  it.each([
    ["every step folded, at the end", false, false], ["only the last text, at the end", true, false], ["every step folded, scrolled up", false, true],
    ["only the last text, scrolled up", true, true]
  ])("%s: an empty wake that joins, starts and ends moves no row, nor does the reply's end for a person reading above", async (_, isLastTextOnly, isUp) => {
    await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Running, 9);
    await feed.scrollToEndAsync();
    if (isUp)
      await feed.scrollByAsync(-250);
    const read = new WatchedPart("read", () => feed.all("[data-message-id=m15] .nol-markdown-view")[0]);
    const line = new WatchedPart("line", () => feed.all(".activity-text, .activity-label").at(-1));
    const parts = isUp ? [read] : [new WatchedPart("step", () => feed.all(".activity-step").at(-1)), line,
      new WatchedPart("stop", () => feed.all(".cancel").at(-1)), new WatchedPart("text", () => feed.all("[data-message-id=m17] .nol-message-header")[0])];
    const moments = [
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke], MessageStatus.Pending, 9)),
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke], MessageStatus.Running, 9)),
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke], MessageStatus.Completed, 9))
    ];
    const ended = await PartShifts.duringAsync(feed.view, [read], () => feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Completed, 9));
    const still = isUp ? ["read 0 px"] : ["step 0 px", "line 0 px", "stop 0 px", "text 0 px"];

    expect(moments).toEqual([still, still, still]);
    if (isUp)
      expect(ended).toEqual(["read 0 px"]);
    expect(feed.messageIds()).not.toContain("m18");
  });

  it.each([["every step folded", false], ["only the last text", true]])("%s: a wake that starts after the reply ended works on the reply's line, and moves no row as it ends with nothing", async (_, isLastTextOnly) => {
    await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told], MessageStatus.Completed, 9);
    await feed.scrollToEndAsync();
    const parts = [new WatchedPart("line", () => feed.all(".activity-text, .activity-label").at(-1)),
      new WatchedPart("text", () => feed.all("[data-message-id=m17] .nol-message-header")[0])];
    const started = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke], MessageStatus.Running, 9));
    const marks = [feed.messageIds().at(-1), feed.all(".activity-dot").length, feed.all(".cancel").length];
    const ended = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke], MessageStatus.Completed, 9));

    expect([started, ended]).toEqual([1, 2].map(() => ["line 0 px", "text 0 px"]));
    expect([marks, feed.messageIds().at(-1), feed.all(".activity-dot").length]).toEqual([["m17", 1, 1], "m17", 0]);
  });

  it.each([
    ["every step folded, at the end", false, false], ["only the last text, at the end", true, false], ["every step folded, scrolled up", false, true],
    ["only the last text, scrolled up", true, true]
  ])("%s: a wake becomes a row with its first step and then its text while the reply above it runs, and the line keeps its place", async (_, isLastTextOnly, isUp) => {
    await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Running, 9);
    await feed.putAsync(18, "m17", [woke], MessageStatus.Running, 9);
    await feed.scrollToEndAsync();
    if (isUp)
      await feed.scrollByAsync(-250);
    const linting = new MessageDetail(1, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
    const linted = new MessageDetail(1, DetailKind.Command, "> npm run lint\nClean.", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
    const said = SampleData.detail(2, DetailKind.Text, "The code is clean.");
    const parts = isUp ? [new WatchedPart("read", () => feed.all("[data-message-id=m15] .nol-markdown-view")[0])]
      : [new WatchedPart("line", () => feed.all(".activity-text, .activity-label").at(-1)), new WatchedPart("stop", () => feed.all(".cancel").at(-1))];
    const moments = [
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke, linting], MessageStatus.Running, 9)),
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke, linted, said], MessageStatus.Running, 9)),
      await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(18, "m17", [woke, linted, said], MessageStatus.Completed, 9))
    ];

    expect(moments).toEqual([1, 2, 3].map(() => isUp ? ["read 0 px"] : ["line 0 px", "stop 0 px"]));
    expect(feed.messageIds().at(-1)).toBe("m18");
  });

  it.each([false, true].flatMap(isLastTextOnly => ["none", "waiting", "running empty", "running with a step", "ended empty", "ended with a text"]
    .map((first): readonly [string, string, boolean] => [first, isLastTextOnly ? "only the last text" : "every step folded", isLastTextOnly]))
  )("with the first wake %s and %s, keeps one line, one Stop and one running step in place through every state of a second wake, asking for a permission or not", async (first, _, isLastTextOnly) => {
    const linting = new MessageDetail(1, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
    const states = new Map<string, readonly [readonly MessageDetail[], MessageStatus]>([
      ["waiting", [[woke], MessageStatus.Pending]], ["running empty", [[woke], MessageStatus.Running]], ["running with a step", [[woke, linting], MessageStatus.Running]],
      ["ended empty", [[woke], MessageStatus.Completed]],
      ["ended with a text", [[woke, linting, SampleData.detail(2, DetailKind.Text, "The code is clean.")], MessageStatus.Completed]]
    ]);
    const asked = new Approval("ap1", "m17", ApprovalKind.Command, "exec", "npm test", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null);
    const reply = [built, told, testing];
    await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", reply, MessageStatus.Running, 9);
    const before = states.get(first);
    if (!Object.isUndefined(before))
      await feed.putAsync(18, "m17", before[0], before[1], 9);
    await feed.scrollToEndAsync();
    const at = Object.isUndefined(before) ? 18 : 19;
    const parts = [new WatchedPart("line", () => feed.all(".activity-text, .activity-label").at(-1)), new WatchedPart("stop", () => feed.all(".cancel").at(-1))];
    const seen: string[] = [];
    for (const [sequence, state] of [[at, "waiting"], [at, "running empty"], [at, "ended empty"], [at + 1, "waiting"], [at + 1, "running empty"],
      [at + 1, "running with a step"], [at + 1, "ended with a text"]] as const) {
      const [details, status] = Required.of(states.get(state));
      const changes: readonly (readonly [string, () => Promise<void>])[] = [
        [state, () => feed.putAsync(sequence, "m17", details, status, 9)],
        [`${state}, asking`, () => {
          feed.context.emit(EventName.ApprovalCreated, asked.toJson());
          return feed.putAsync(17, "m16", reply, MessageStatus.AwaitingApproval, 9);
        }],
        [`${state}, answered`, () => {
          feed.context.emit(EventName.ApprovalUpdated, asked.withDecision("yes", SampleData.timestamp).toJson());
          return feed.putAsync(17, "m16", reply, MessageStatus.Running, 9);
        }]
      ];
      for (const [name, change] of changes) {
        const shifts = await PartShifts.duringAsync(feed.view, parts, change);
        const marks = [".activity-dot", ".cancel", ".activity-text, .activity-label", ".activity-step"].map(t => feed.all(t).length);
        const shown = [...shifts, ...marks, feed.messageIds().includes(`m${sequence}`) === state.endsWith("a step") || state.endsWith("a text")].join(" | ");
        if (shown !== "line 0 px | stop 0 px | 1 | 1 | 1 | 1 | true")
          seen.push(`${name}: ${shown}`);
      }
    }

    expect(seen).toEqual([]);
  });

  it.each([["every step folded", false], ["only the last text", true]])("%s: the line's Stop stops every reply of the group that runs, and not one that waits", async (_, isLastTextOnly) => {
    const linting = new MessageDetail(1, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
    feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
    await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Running, 9);
    await feed.putAsync(18, "m17", [woke, linting], MessageStatus.Running, 9);
    await feed.putAsync(19, "m17", [woke], MessageStatus.Pending, 9);
    await feed.scrollToEndAsync();
    const stops = feed.all(".cancel").length;
    await feed.clickAsync(".cancel");

    expect(stops).toBe(1);
    expect(feed.context.requests.filter(t => t.method === "teamrun.messageCancel").map(t => MessageIdParams.fromJson(t.parameters).messageId)).toEqual(["m17", "m18"]);
  });

  it("with only the last text shown, gives a wake's steps no room under the line, and keeps the line under the wake's text while the reply above runs", async () => {
    await feed.set(Resources.showLastTextOnlySetting, true).own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told, testing], MessageStatus.Running, 9);
    await feed.scrollToEndAsync();
    const step = new MessageDetail(1, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b3" }, SampleData.timestamp);
    await feed.putAsync(18, "m17", [woke, step], MessageStatus.Running, 9);
    const working = Required.of(feed.all("[data-message-id=m18]")[0]).getBoundingClientRect().height;
    await feed.putAsync(18, "m17", [woke, step, SampleData.detail(2, DetailKind.Text, "The code is clean.")], MessageStatus.Completed, 9);
    await Wait.until(() => expect(feed.all("[data-message-id=m18] .nol-markdown-view")
      .map(t => t.textContent.trim())).toEqual(["The code is clean."]), MarkdownWait.coldImport);
    const text = Required.of(feed.all("[data-message-id=m18] .nol-markdown-view")[0]).getBoundingClientRect();
    const lines = feed.all(".activity-text, .activity-label").map(t => t.getBoundingClientRect().top);

    expect(working).toBe(0);
    expect(Required.of(lines.at(-1))).toBeGreaterThanOrEqual(text.bottom);
  });

  it("gives an empty wake no row under a wake of the same reply when that reply isn't loaded, and its own row under one of another", async () => {
    await feed.own("Build it.", 9).openAsync();
    await feed.putAsync(17, "gone", [woke, told], MessageStatus.Completed, 9);
    await feed.putAsync(18, "gone", [woke], MessageStatus.Running, 9);
    const same = feed.messageIds().at(-1);
    await feed.putAsync(18, "gone", [woke], MessageStatus.Completed, 9);
    await feed.putAsync(19, "lost", [woke], MessageStatus.Running, 9);

    expect([same, feed.messageIds().at(-1)]).toEqual(["m17", "m19"]);
  });

  it("gives an empty wake its own row while it runs under another teammate's words, and none once it ends", async () => {
    await feed.own("Build it.", 9).openAsync();
    await feed.putAsync(17, "m16", [built, told], MessageStatus.Completed, 9);
    await feed.putAsync(18, "m13", [woke], MessageStatus.Running, 9);
    const running = feed.messageIds().at(-1);
    await feed.putAsync(18, "m13", [woke], MessageStatus.Completed, 9);

    expect([running, feed.messageIds().at(-1)]).toEqual(["m18", "m17"]);
  });
});
