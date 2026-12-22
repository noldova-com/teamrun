/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Approval, ApprovalKind, ApprovalRefusal, ApprovalStatus, MethodName } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with an answered request", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it.each([["30rem", ["npm test", "· in trails", "· Allowed once by you"]], ["29.9rem", ["npm test", "· Allowed once"]]])(
    "leaves out the folder and who answered only under 30rem, at %s", async (width, shown) => {
      const answered = new Approval("q1", "r9", ApprovalKind.Command, "commandExecution", "npm test", { command: "npm test", cwd: "/work/trails" }, SampleData.approval.options,
        ApprovalStatus.Pending, null, SampleData.timestamp, null).withDecision("yes", SampleData.timestamp);
      feed = new OtherChatsFeed(width).own("Build it.", 0).noted("wentAhead", "Bob waits.", 0, { chatId: "c2", messageId: "r9", teammateName: "Bob" });
      feed.context.answer(MethodName.ApprovalList, () => [answered.toJson()]);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".nol-teamrun-answered")).toHaveLength(1));
      const parts = [".nol-teamrun-answer-words", ".nol-teamrun-answer-where", ".nol-teamrun-answer-outcome"].map(t => Required.of(feed.all(t)[0]));

      expect(parts.filter(t => t.checkVisibility()).map(t => t.innerText.trim())).toEqual(shown);
    });

  it.each([ApprovalRefusal.ModeChanged, ApprovalRefusal.Withdrawn, null])("shows who ended a request with reason %s", async reason => {
    const pending = new Approval("q1", "r9", ApprovalKind.Command, "commandExecution", "npm test", { command: "npm test", cwd: "/work/trails" }, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const answered = reason === null ? pending.withDecision("no", SampleData.timestamp) : pending.withRefusal("no", SampleData.timestamp, reason);
    feed = new OtherChatsFeed("42rem").own("Check the tests.", 0).noted("wentAhead", "Bob waits.", 0, { chatId: "c2", messageId: "r9", teammateName: "Bob" });
    feed.context.answer(MethodName.ApprovalList, () => [answered.toJson()]);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".nol-teamrun-answered")).toHaveLength(1));
    const outcome = Required.of(feed.all(".nol-teamrun-answer-outcome")[0]);
    const withdrawn = reason === ApprovalRefusal.Withdrawn;
    expect(outcome.innerText.trim()).toBe(withdrawn ? "· Withdrawn" : reason === null ? "· Denied by you" : "· Denied by TeamRun");
    expect(outcome.scrollWidth).toBeLessThanOrEqual(outcome.clientWidth);
    Required.of(feed.all(".nol-teamrun-answered .nol-teamrun-answer-toggle")[0]).click();
    await Wait.until(() => expect(feed.all(".nol-teamrun-answer-card")).toHaveLength(1));
    const card = Required.of(feed.all(".nol-teamrun-answer-card")[0]);
    expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
    if (reason === null)
      expect(card.innerText).toContain("You,");
    else {
      expect(card.innerText).not.toContain("You,");
      expect(card.innerText).toContain(withdrawn ? "The teammate withdrew this request." : "TeamRun denied this request because the permission mode changed.");
    }
  });
});
