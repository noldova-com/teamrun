/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  Approval, ApprovalKind, ApprovalListParams, ApprovalStatus, DetailKind, EventName, MessageDetail, MessageStatus, MethodName
} from "@noldova/teamrun.protocol";

import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's opened parts when their row leaves and comes back", () => {
  const long = Array.from({ length: 40 }, (_, index) => `echo line ${String(index)}`).join("\n");
  const request = (messageId: string): Approval => new Approval("q1", messageId, ApprovalKind.Command, "exec", long, null, SampleData.approval.options,
    ApprovalStatus.Pending, null, SampleData.timestamp, null);
  const waiting = "nol-teamrun-waiting-line";
  const toggle = `${waiting} .nol-teamrun-answer-toggle`;
  const more = ".nol-permission-card-more";
  let feed: OtherChatsFeed;
  let asked: Approval;

  beforeEach(() => {
    feed = new OtherChatsFeed().own("Build it.", 0);
  });

  afterEach(() => feed.release());

  async function openAsync(): Promise<void> {
    feed.own("Go.", 1).reply("A long answer. ".repeat(600), 1);
    feed.view.element().style.height = "300px";
    await feed.openAsync();
  }

  async function openAskedAsync(approval: Approval): Promise<void> {
    asked = approval;
    feed.context.answer(MethodName.ApprovalListPending, () => [asked].filter(t => t.status === ApprovalStatus.Pending).map(t => t.toJson()))
      .answer(MethodName.ApprovalList, t => {
        const { messageId, chatId, afterId } = ApprovalListParams.fromJson(t);
        return Object.isNull(afterId) && (messageId === asked.messageId || Object.isNull(messageId) && chatId === "c1" && asked.messageId === "m1") ? [asked.toJson()] : [];
      });
    await openAsync();
    feed.context.emit(EventName.ApprovalCreated, asked.toJson());
    await feed.view.settleAsync();
  }

  function openWaitingAsync(isUnderReply: boolean = false): Promise<void> {
    if (isUnderReply)
      feed.reply("I asked Bob.", 0);
    feed.noted("wentAhead", "Bob waits.", 0, { chatId: "c2", messageId: "r9", teammateName: "Bob" });
    return openAskedAsync(request("r9"));
  }

  async function leaveAsync(part: string, isChatLeft: boolean): Promise<void> {
    if (isChatLeft)
      return feed.reopenAsync();
    const viewport = Required.of(feed.view.viewport());
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    viewport.scrollTop = viewport.scrollHeight;
    viewport.dispatchEvent(new Event("scroll"));
    await feed.view.settleAsync();
    await Wait.until(() => expect(feed.all(part)).toHaveLength(0));
  }

  async function showAsync(part: string): Promise<HTMLElement> {
    await feed.scrollByAsync(-Required.of(feed.view.viewport()).scrollHeight);
    await Wait.until(() => expect(feed.all(part).length).toBeGreaterThan(0));
    return Required.of(feed.all(part)[0]);
  }

  it.each([false, true].flatMap(t => [
    { leaves: "scrolls on at once", isChatLeft: false, isDrawn: false, isUnderReply: t },
    { leaves: "leaves the chat at once", isChatLeft: true, isDrawn: false, isUnderReply: t },
    { leaves: "scrolls on once it's drawn", isChatLeft: false, isDrawn: true, isUnderReply: t },
    { leaves: "leaves the chat once it's drawn", isChatLeft: true, isDrawn: true, isUnderReply: t }
  ]))("keeps a waiting line's request open, and closed again, when the person clicks it and $leaves, with the line under a reply: $isUnderReply", async ({
    isChatLeft, isDrawn, isUnderReply
  }) => {
    await openWaitingAsync(isUnderReply);
    const states = [(await showAsync(toggle)).getAttribute("aria-expanded")];
    for (let round = 0; round < 2; round++) {
      Required.of(feed.all(toggle)[0]).click();
      if (isDrawn)
        await feed.view.settleAsync();
      await leaveAsync(waiting, isChatLeft);
      states.push((await showAsync(toggle)).getAttribute("aria-expanded"));
    }

    expect(states).toEqual(["false", "true", "false"]);
    expect(feed.all(`nol-teamrun-history-message ${waiting}`)).toHaveLength(isUnderReply ? 1 : 0);
  });

  it("forgets a waiting line's open request once it closes, while its row is away", async () => {
    await openWaitingAsync();
    (await showAsync(toggle)).click();
    await leaveAsync(waiting, false);
    const choices = feed.view.store().sourceChoicesOf("c1");
    const kept = choices.requestOf("m1");
    asked = asked.withDecision("yes", SampleData.timestamp);
    feed.context.emit(EventName.ApprovalUpdated, asked.toJson());
    await feed.view.settleAsync();
    const closed = choices.requestOf("m1");
    (await showAsync(".work-open")).click();
    await feed.view.settleAsync();
    const shown = (await showAsync("nol-teamrun-request-line .nol-teamrun-answer-toggle")).getAttribute("aria-expanded");

    expect([kept, closed, shown]).toEqual(["q1", null, "false"]);
  });

  it.each([["waiting line", "scrolls on", false], ["waiting line", "leaves the chat", true], ["reply", "scrolls on", false], ["reply", "leaves the chat", true]])(
    "keeps all lines of a request shown in a %s, and fewer again, when the person %s", async (place, _, isChatLeft) => {
      if (place === "reply")
        await openAskedAsync(request(feed.put(1, "m0", [WorkingGroup.testing], MessageStatus.AwaitingApproval, 0).messageAt(1).id));
      else {
        await openWaitingAsync();
        (await showAsync(toggle)).click();
        await feed.view.settleAsync();
      }
      const read = async (): Promise<string> => (await showAsync(more)).textContent.trim();
      const drawn = [await read()];
      const kept = [...drawn];
      for (let round = 0; round < 2; round++) {
        await feed.clickAsync(more);
        drawn.push(await read());
        await leaveAsync(more, isChatLeft);
        kept.push(await read());
      }

      expect(kept).toEqual(drawn);
      expect([drawn[0] === drawn[1], drawn[0] === drawn[2]]).toEqual([false, true]);
    });

  it("keeps a line and its entry open, and closed again, when the person leaves the chat", async () => {
    feed.from("Bob", "The report is ready.\n\nIt has two parts.\n\nRead both.", 0);
    await openAsync();
    await showAsync(".work-open");
    const read = (): readonly number[] => [".work-entry", ".work-body"].map(t => feed.all(t).length);
    const seen = [read()];
    for (const presses of [[".work-open", ".work-entry button.work-row"], [".work-entry button.work-row"], [".work-open"]]) {
      for (const press of presses)
        await feed.clickAsync(press);
      await feed.reopenAsync();
      await showAsync(".work-open");
      seen.push(read());
    }

    expect(seen).toEqual([[0, 0], [1, 1], [1, 0], [0, 0]]);
  });

  it("keeps the messages that wait for their turn open, and closed again, when the person leaves the chat", async () => {
    const button = ":is(.work-waiting, .line-waiting)";
    feed.from("Carol", "Carol reports.", 1).from("Carol", "Carol asks.", 2).put(3, "m2", [], MessageStatus.Pending, 2);
    await feed.openAsync();
    const read = (): string | null => Required.of(feed.all(button)[0]).getAttribute("aria-expanded");
    const seen = [read()];
    for (let round = 0; round < 2; round++) {
      await feed.clickAsync(button);
      await feed.reopenAsync();
      seen.push(read());
    }

    expect(seen).toEqual(["false", "true", "false"]);
  });

  it.each([["scrolls on", false], ["leaves the chat", true]])("keeps a file opened in a line's entry when the person %s", async (_, isChatLeft) => {
    const woken = [WorkingGroup.woke, new MessageDetail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp)];
    feed.set(Resources.showLastTextOnlySetting, true)
      .put(1, "m0", [JoinedFiles.edit("a.ts", "@@ -1 +1 @@\n-one\n+two\n"), JoinedFiles.said("I fixed the link.")], MessageStatus.Completed, 0)
      .put(2, "m1", [...woken, JoinedFiles.edit("b.ts", "@@ -2 +2 @@\n-three\n+four\n", "update", 2)], MessageStatus.Completed, 0);
    await openAsync();
    await showAsync(".activity-toggle");
    await feed.clickAsync(".activity-toggle");
    await feed.clickAsync(".work-open");
    await feed.clickAsync(".work-row:has([data-entry='m2:files'])");
    for (const folded of feed.all(".work-files button.header[aria-expanded=false]"))
      folded.click();
    await feed.view.settleAsync();
    await feed.clickAsync(".work-files button.name");
    const read = (): readonly string[] => feed.shownTexts(".work-files .diff > div");
    const opened = read();
    await leaveAsync(".activity-toggle", isChatLeft);
    await showAsync(".work-files");

    expect([opened, read()]).toEqual([["@@ -2 +2 @@", "-three", "+four"], ["@@ -2 +2 @@", "-three", "+four"]]);
  });
});
