/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Approval, ApprovalKind, ApprovalRefusal, ApprovalStatus, MethodName, PermissionPayload, PermissionRisk } from "@noldova/teamrun.protocol";

import { AnsweredFontCase } from "../../../fixtures/answered-font-case.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with an answered request", () => {
  let feed: OtherChatsFeed;

  const openLineAsync = async (): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".work-open")).toHaveLength(1));
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all(".nol-teamrun-answered")).toHaveLength(1));
  };

  afterEach(() => feed.release());

  it.each([["30rem", ["npm test", "· in trails", "· Allowed once by you"]], ["29.9rem", ["npm test", "· Allowed once"]]])(
    "leaves out the folder and who answered only under 30rem, at %s", async (width, shown) => {
      const answered = new Approval("q1", "r9", ApprovalKind.Command, "commandExecution", "npm test", { command: "npm test", cwd: "/work/trails" }, SampleData.approval.options,
        ApprovalStatus.Pending, null, SampleData.timestamp, null).withDecision("yes", SampleData.timestamp);
      feed = new OtherChatsFeed(width).own("Build it.", 0).noted("wentAhead", "Bob waits.", 0, { chatId: "c2", messageId: "r9", teammateName: "Bob" });
      feed.context.answer(MethodName.ApprovalList, () => [answered.toJson()]);
      await openLineAsync();
      const parts = [".nol-teamrun-answer-words", ".nol-teamrun-answer-where", ".nol-teamrun-answer-outcome"].map(t => Required.of(feed.all(t)[0]));

      expect(parts.filter(t => t.checkVisibility()).map(t => t.innerText.trim())).toEqual(shown);
    });

  it.each([
    new AnsweredFontCase("a command in the code font", ApprovalKind.Command, "npm test", true),
    new AnsweredFontCase("a file change's path in the line's own font", ApprovalKind.FileChange, "src/notes/trail-form.ts", false)
  ])("shows $name", async ({ kind, words, isCode }) => {
    const answered = new Approval("q1", "r9", kind, "commandExecution", words, null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null).withDecision("yes", SampleData.timestamp);
    feed = new OtherChatsFeed("42rem").own("Build it.", 0).noted("wentAhead", "Bob waits.", 0, { chatId: "c2", messageId: "r9", teammateName: "Bob" });
    feed.context.answer(MethodName.ApprovalList, () => [answered.toJson()]);
    await openLineAsync();
    const shown = Required.of(feed.all(".nol-teamrun-answered .nol-teamrun-answer-words")[0]);
    const line = getComputedStyle(Required.of(feed.all(".nol-teamrun-answered .nol-teamrun-answer-outcome")[0])).fontFamily;

    expect([shown.innerText.trim(), getComputedStyle(shown).fontFamily !== line]).toEqual([words, isCode]);
  });

  it.each([
    [ApprovalKind.Command, ApprovalRefusal.Expired, "Expired", "Nobody answered this request in time."],
    [ApprovalKind.Command, ApprovalRefusal.Stopped, "Withdrawn", "The reply was stopped before this request was answered."],
    [ApprovalKind.Command, ApprovalRefusal.Withdrawn, "Withdrawn", "The teammate withdrew this request."],
    [ApprovalKind.Permission, ApprovalRefusal.Withdrawn, "Withdrawn", "This request was withdrawn before it was answered."],
    [ApprovalKind.Command, ApprovalRefusal.ModeChanged, "Denied by TeamRun", "TeamRun denied this request because the permission mode changed."],
    [ApprovalKind.Command, ApprovalRefusal.Restricted, "Denied by TeamRun", "TeamRun denied this request because the permission mode doesn't allow it."],
    [ApprovalKind.Command, null, "Denied by you", "You,"]
  ] as const)("shows who ended a %s request with reason %s", async (kind, reason, label, explanation) => {
    const options = reason === ApprovalRefusal.ModeChanged ? SampleData.approval.options.filter(t => t.id === "yes") : SampleData.approval.options;
    const pending = kind === ApprovalKind.Permission
      ? new Approval("q1", "r9", kind, "notes.deleteItem", "Delete a note", new PermissionPayload("notes", null, PermissionRisk.High, []).toJson(), options,
        ApprovalStatus.Pending, null, SampleData.timestamp, null)
      : new Approval("q1", "r9", kind, "commandExecution", "npm test", { command: "npm test", cwd: "/work/trails" }, options,
        ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const answered = reason === null ? pending.withDecision("no", SampleData.timestamp)
      : pending.withRefusal(reason === ApprovalRefusal.Restricted ? "no" : null, SampleData.timestamp, reason);
    feed = new OtherChatsFeed("42rem").own("Check the tests.", 0).noted("wentAhead", "Bob waits.", 0, { chatId: "c2", messageId: "r9", teammateName: "Bob" });
    feed.context.answer(MethodName.ApprovalList, () => [answered.toJson()]);
    await openLineAsync();
    const outcome = Required.of(feed.all(".nol-teamrun-answer-outcome")[0]);
    expect(outcome.innerText.trim()).toBe(`· ${label}`);
    expect(outcome.scrollWidth).toBeLessThanOrEqual(outcome.clientWidth);
    Required.of(feed.all(".nol-teamrun-answered .nol-teamrun-answer-toggle")[0]).click();
    await Wait.until(() => expect(feed.all("nol-teamrun-request-card")).toHaveLength(1));
    const card = Required.of(feed.all("nol-teamrun-request-card")[0]);
    expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
    expect(card.innerText).toContain(explanation);
    expect(card.querySelector(".nol-permission-card-outcome-label")?.textContent?.trim()).toBe(label.split(" by ")[0]);
    expect(card.querySelector("button:not([disabled])")).toBeNull();
    if (reason !== null)
      expect(card.innerText).not.toContain("You,");
  });
});
