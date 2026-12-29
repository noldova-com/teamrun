/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { GitLinkReferences } from "@noldova/git.window";
import {
  BackgroundTask, BackgroundTaskStatus, Chat, ChatListParams, CommandMoveParams, ContentClip, ContentRange, DetailKind, EventName, MessageDetail, MessageIdParams,
  MessageStatus, MethodName, ProviderKind
} from "@noldova/teamrun.protocol";
import { LinkReference, LinkReferenceImage } from "@noldova/ui.components.angular";

import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FakeGitLinkReferences } from "../../../fixtures/fake-git-link-references.fixture";
import { FakeLinkReferenceSource } from "../../../fixtures/fake-link-reference-source.fixture";
import { LineActions } from "../../../fixtures/line-actions.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's work line, as the person acts on it", () => {
  const { Completed: ended, Running: running } = MessageStatus;
  const known = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
  const unknown = "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";
  const { whole } = LineActions;
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]).own("Build it.", 0);
  });

  afterEach(() => feed.release());

  it.each([{ name: "takes it", isTaken: true }, { name: "refuses it", isTaken: false }])(
    "copies only the reply joined under the line from the line's Copy, and says Copied only when the clipboard $name", async ({ isTaken }) => {
      const writer = LineActions.clipboard();
      writer.answer = () => Promise.resolve(isTaken);
      await new WorkingGroup(feed, [ended, ended], [WorkingGroup.quiet]).openAsync();
      const copy = Required.of(feed.all(`${WorkingGroup.line} .work-copy`)[0]);
      const before = copy.getAttribute("aria-label");
      copy.click();
      await Wait.until(() => expect(writer.texts).toHaveLength(1));
      await feed.view.settleAsync();
      const after = Required.of(feed.all(`${WorkingGroup.line} .work-copy`)[0]).getAttribute("aria-label");

      expect([before, after]).toEqual([Resources.copyMessageLabel, isTaken ? Resources.copiedLabel : Resources.copyMessageLabel]);
      expect(writer.texts).toEqual(["Part 1 is done."]);
    });

  it("shows no button for a check of the reply's work and asks for none", async () => {
    await new WorkingGroup(feed, [ended, ended], [WorkingGroup.quiet]).openAsync();
    const names = feed.all("button").map(t => `${t.getAttribute("aria-label") ?? ""} ${t.textContent}`);

    expect(names.length).toBeGreaterThan(1);
    expect(names.filter(t => /\bcheck/i.test(t))).toEqual([]);
    expect([MethodName.WorkCheckList, MethodName.WorkCheckRead, MethodName.WorkCheckStart].flatMap(t => feed.context.allParametersOf(t))).toEqual([]);
  });

  it("takes a reply that waits for its turn out of the queue from its Remove on the opened line", async () => {
    LineActions.queue(feed);
    feed.context.answer(MethodName.MessageCancel, () => feed.messageAt(7).toJson());
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all(".work-remove")).toHaveLength(1));
    await feed.clickAsync(".work-remove");

    expect(feed.context.allParametersOf(MethodName.MessageCancel)).toEqual([new MessageIdParams("m7").toJson()]);
  });

  it("moves, hides and covers nothing in the opened line, its messages and the one that waits, under the pointer", async () => {
    PointedRow.applyLook();
    LineActions.queue(feed);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all(".work-remove")).toHaveLength(1));
    const rows = feed.all(".work-heading, .work-entry");

    expect(rows.length).toBeGreaterThan(3);
    for (const row of rows)
      expect(await PointedRow.changesAsync(row)).toEqual([]);
  });

  it("moves, hides and covers nothing in the opened line's cut message under the pointer", async () => {
    PointedRow.applyLook();
    await feed.from("Bob", "Compare the new coastal survey with the map of last year. ".repeat(6), 1).openAsync();
    await feed.clickAsync(".work-open");
    const row = Required.of(feed.all(".work-entry")[0]);

    expect(await PointedRow.changesAsync(row)).toEqual([]);
  });

  it("moves, hides and covers nothing in the line as its Copy and statistics show under the pointer", async () => {
    PointedRow.applyLook();
    await new WorkingGroup(feed, [ended, ended], [WorkingGroup.quiet]).openAsync();
    const line = Required.of(feed.all(`${WorkingGroup.line} .work-heading`)[0]);

    expect(await PointedRow.changesAsync(line)).toEqual([]);
    expect(feed.all(`${WorkingGroup.line} .work-copy`)[0]?.checkVisibility({ opacityProperty: true, visibilityProperty: true })).toBe(true);
  });

  it("opens a message's web link and a file in the chat's folder, and names a known chat, from its opened entry on the line", async () => {
    feed.context.answer(MethodName.ChatList, () => [SampleData.conversation, new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp),
      new Chat(known, "p1", "Design", SampleData.timestamp, SampleData.timestamp)].map(t => t.toJson()));
    feed.from("Bob", `Read [the guide](https://example.com/guide) and [x.ts](x.ts).\n\nAsk in ${known} or in ${unknown}, then come back.`, 1);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await feed.clickAsync(".work-entry .work-row");
    await Wait.until(() => expect(feed.all(".work-body a.nol-markdown-file-link")).toHaveLength(1), MarkdownWait.coldImport);
    const body = Required.of(feed.all(".work-body")[0]);
    Required.of(body.querySelector<HTMLElement>("a[href='https://example.com/guide']")).click();
    Required.of(body.querySelector<HTMLElement>("a.nol-markdown-file-link")).click();
    await feed.view.settleAsync();

    expect(feed.context.links).toEqual(["https://example.com/guide"]);
    await Wait.until(() => expect(feed.context.openedFiles).toEqual(["D:\\repo\\x.ts"]));
    expect([body.textContent.includes("Design"), body.textContent.includes(known), body.textContent.includes(unknown)]).toEqual([true, false, true]);
  });

  describe("with a message and a reply from a chat of another project on one line", () => {
    const own = SampleData.project.rootPath;
    const other = SampleData.otherProject.rootPath;
    const icon = new LinkReferenceImage(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNoCrgPRwzEcQC6IhsRLJyGqgAAAABJRU5ErkJggg==");
    const items = "https://git.example.com/items/";
    const itemOf = (folder: string | null): string => `${items}${folder === other ? "other" : "own"}/12`;
    const sources = new Map([own, other].map(t => [t, new FakeLinkReferenceSource(new Map([[itemOf(t), new LinkReference("Item 12", "Work item", icon)]]),
      new Map([["#12", itemOf(t)]]))]));
    let git: FakeGitLinkReferences;
    let withdraw: () => void;

    beforeEach(async () => {
      const elsewhere = new Chat("c9", SampleData.otherProject.id, "Elsewhere", SampleData.timestamp, SampleData.timestamp);
      const none = new FakeLinkReferenceSource();
      git = new FakeGitLinkReferences(none, t => sources.get(t ?? String.empty) ?? none, items);
      withdraw = GitLinkReferences.provide(git);
      feed.context.answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project), SampleData.listed(SampleData.otherProject)])
        .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.otherProject.id ? [elsewhere.toJson()] : [SampleData.conversation.toJson()]);
      feed.from("Bob", "Read [the notes](notes.md) for #12.", 1, "c9")
        .woken(["Alice"], 2, [], { wakeChatId: "c9", wakeReplies: [{ name: "Alice", status: ended, text: "Read [the readme](README.md) for #12." }] });
      await feed.openAsync();
      await feed.clickAsync(".work-open");
      for (const index of [0, 1])
        await feed.clickAsync(".work-entry .work-row", index);
      await Wait.until(() => expect([".nol-markdown-file-link", ".nol-link-reference-chip"].map(t => feed.all(`.work-body a${t}`).length)).toEqual([2, 2]),
        MarkdownWait.coldImport);
    });

    afterEach(() => withdraw());

    it("opens the reply's file and its numbers in the folder of the chat it came from, and the message's in this chat's", async () => {
      for (const link of feed.all(".work-body a.nol-markdown-file-link, .work-body a.nol-link-reference-chip"))
        link.click();

      await Wait.until(() => expect(feed.context.openedFiles).toEqual([`${own}\\notes.md`, `${other}\\README.md`]));
      expect([git.opened, feed.all(".work-message").map(t => t.getAttribute(Resources.sourceChatAttribute))])
        .toEqual([[`${own} ${itemOf(own)}`, `${other} ${itemOf(other)}`], ["c1", "c9"]]);
    });

    it("asks for the reply's references once, not again when another message joins the line", async () => {
      const asked = (): number => git.folders.filter(t => t === other).length;
      const before = [asked(), feed.all(".work-entry").length];

      await feed.from("Carol", "And now?", 3, "c9").receiveAsync();
      await Wait.until(() => expect(feed.all(".work-entry")).toHaveLength(3));

      expect([before, asked()]).toEqual([[1, 2], 1]);
    });
  });

  it("names a line of chats that sent no reply by what it holds, when it counts no message, command or work", async () => {
    const chats = [{ wakeChatId: "c2", count: 2, wakeEnd: "lost" }, { wakeChatId: "c3", count: 1, wakeEnd: "lost" }];
    feed.woken([], 1, [], { wakeChats: chats }).woken([], 2, [], { wakeChats: chats });
    await feed.openAsync();

    await Wait.until(() => expect(feed.shownTexts(`${WorkingGroup.line} .work-open .work-fixed`)[0]).toBe(Resources.formatNoReplyChats(2)));
  });

  it("asks once to move a running command when the person presses its Move again before the first move is done", async () => {
    const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
    const moved = new DeferredResponse();
    feed.context.answer(MethodName.ProviderKindList, () => [codex.toJson()]).answer(MethodName.MessageCommandMove, () => moved.promise);
    feed.put(1, "m0", [WorkingGroup.command("Run the tests")], running, 0).put(2, "m0", [WorkingGroup.woke, WorkingGroup.testing], running, 0)
      .put(3, "m0", [WorkingGroup.woke, WorkingGroup.command("Check the style")], running, 0);
    await feed.openAsync();
    feed.context.emit(EventName.ProviderKindsChanged, null);
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all(".work-move")).toHaveLength(1));
    await feed.clickAsync(".work-move");
    await feed.clickAsync(".work-move");
    const moves = feed.context.allParametersOf(MethodName.MessageCommandMove);
    moved.resolve(feed.messageAt(3).toJson());

    expect(moves).toEqual([new CommandMoveParams("m3", 1).toJson()]);
  });

  it("shows a running background command's output so far in its opened entry on the line", async () => {
    const task = new BackgroundTask("b0", "c1", "m2", "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(0), null,
      "2 passed so far", null, false, "Run the tests");
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task]));
    feed.put(1, "m0", [WorkingGroup.command("Check the style")], running, 0).put(2, "m0", [WorkingGroup.woke, WorkingGroup.testing], running, 0);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all(".work-entry").some(t => t.textContent.includes("Run the tests"))).toBe(true));
    const entry = Required.of(feed.all(".work-entry").find(t => t.textContent.includes("Run the tests")));
    Required.of(entry.querySelector<HTMLElement>("button.work-row")).click();
    await feed.view.settleAsync();

    await Wait.until(() => expect(feed.shownTexts(".work-body .raw-output .nol-tool-call-output")).toEqual(["2 passed so far"]));
  });

  it.each([{ name: "can", isRead: true }, { name: "can't", isRead: false }])(
    "copies only the reply joined under the line from the line's Copy once the rest of its cut text is read, when it $name be read", async ({ isRead }) => {
      const writer = LineActions.clipboard();
      feed.context.answer(MethodName.MessageContentRead,
        () => isRead ? new ContentRange(whole, whole.length, true).toJson() : Promise.reject(new Error("Gone.")));
      feed.put(1, "m0", WorkingGroup.answered(0), ended, 0).put(2, "m1", WorkingGroup.quiet, ended, 0)
        .put(3, "m1", [WorkingGroup.woke, WorkingGroup.tested, LineActions.cut(2)], ended, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(`${WorkingGroup.line} .work-copy`)).toHaveLength(1), MarkdownWait.coldImport);
      Required.of(feed.all(`${WorkingGroup.line} .work-copy`)[0]).click();
      await Wait.until(() => expect(feed.context.allParametersOf(MethodName.MessageContentRead).length).toBeGreaterThan(0));
      await feed.view.settleAsync();
      await feed.view.settleAsync();

      expect(writer.texts).toEqual(isRead ? [whole] : []);
    });

  it("shows the whole of a cut reply in a woken message's opened entry on the line", async () => {
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange(whole, whole.length, true).toJson());
    const wake = new MessageDetail(0, DetailKind.Text, "Woken.", { source: "chatWake", wakeId: "wake-1", wakeSourceMessageId: "q0", wakeChatId: "c2",
      wakeReplies: [{ name: "Bob", status: ended, text: LineActions.shown }] }, OtherChatsFeed.at(1), null,
    [new ContentClip(ContentClip.pathOf(["payload", "wakeReplies", 0, "text"]), whole.length)]);
    feed.fromWith("Bob", [wake], 1).from("Bob", "And one more.", 2);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await feed.clickAsync(".work-entry button.work-row");

    await Wait.until(() => expect(feed.shownTexts(".work-body .nol-markdown-view").join()).toContain("Paragraph 39 of the answer."), MarkdownWait.coldImport);
  });

  it("shows the whole of a cut answer from another chat in its opened row while the reply to it waits for its turn", async () => {
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange(whole, whole.length, true).toJson());
    const wake = new MessageDetail(0, DetailKind.Text, "Woken.", { source: "chatWake", wakeId: "wake-2", wakeSourceMessageId: "q0", wakeChatId: "c2",
      wakeReplies: [{ name: "Bob", status: ended, text: LineActions.shown }] }, OtherChatsFeed.at(2), null,
    [new ContentClip(ContentClip.pathOf(["payload", "wakeReplies", 0, "text"]), whole.length)]);
    feed.from("Alice", "Before.", 1).fromWith("Bob", [wake], 2).put(3, "m2", [], MessageStatus.Pending, 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await feed.clickAsync(".work-entry button.work-row");
    await Wait.until(() => expect(feed.context.count(MethodName.MessageContentRead)).toBe(1));
    await feed.view.settleAsync();

    await Wait.until(() => expect(feed.shownTexts(".work-body .nol-markdown-view").join()).toContain("Paragraph 39 of the answer."), MarkdownWait.coldImport);
    expect(feed.all(".work-remove")).toHaveLength(1);
  });

  it("keeps a line that starts before the shown page, with the messages it has, when the earlier page can't be read", async () => {
    feed.failEarlier();
    for (let index = 0; index < 48; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 2).from("Bob", "Third.", 3).from("Alice", "Fourth.", 4);
    for (let index = 0; index < 47; index++)
      feed.own("After.", 5);
    feed.view.element().style.height = "12000px";
    await feed.openAsync();
    await feed.view.settleAsync();

    expect(LineActions.linesOf(feed)).toEqual(["3 messages from Alice, Bob · 12:02–12:04 PM"]);
  });
});
