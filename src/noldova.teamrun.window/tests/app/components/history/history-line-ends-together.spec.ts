/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Approval, ApprovalKind, ApprovalStatus, BackgroundTask, BackgroundTaskStatus, EventName, type MessageDetail, MessageStatus, MethodName,
  Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe.each([false, true])("HistoryComponent with a line whose replies end one after another, last text only: %s", isLastTextOnly => {
  const at = (details: readonly MessageDetail[], minute: number): readonly MessageDetail[] => LineSteps.timed(details, minute);
  const working = / · working for 1m 30s \| 12:09–12:10 PM$/u;
  const task = new BackgroundTask("b1", "c1", "m1", "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(9), null, "");
  const approval = new Approval("ap1", "m3", ApprovalKind.Command, "exec", "npm publish", null, SampleData.approval.options, ApprovalStatus.Pending, null,
    SampleData.timestamp, null);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly);
  });

  afterEach(() => feed.release());

  const lineAsync = async (): Promise<string | undefined> => {
    await feed.openAsync();
    await feed.passAsync(10.5 * Resources.minuteMilliseconds);
    return feed.rows().at(0);
  };

  it("says how long one reply works while it runs, and how long it worked, with its check, once it ends", async () => {
    feed.from("Ada", "First.", 9).put(1, "m0", at(LineSteps.ran, 9), MessageStatus.Running, 9);
    const running = await lineAsync();
    await feed.putAsync(1, "m0", at(LineSteps.ran, 9), MessageStatus.Completed, 9, 10);

    expect(running).toBe("1 message from Ada · working for 1m 30s | 12:09–12:10 PM");
    await Wait.until(() => expect(feed.rows().at(0)).toBe("1 message from Ada · worked for 1m 1s | 12:09–12:10 PM | check"), MarkdownWait.coldImport);
  });

  it("says the line works while a reply after an ended one runs, and that it worked, with the check, once both end", async () => {
    feed.from("Ada", "First.", 9).put(1, "m0", at(LineSteps.all, 9), MessageStatus.Completed, 9).from("Bob", "Second.", 10)
      .put(3, "m2", at(LineSteps.ran, 10), MessageStatus.Running, 10);
    const running = await lineAsync();
    const live = feed.all(".work-dot").length;
    await feed.putAsync(3, "m2", at(LineSteps.ran, 10), MessageStatus.Completed, 10);

    expect([running, live]).toEqual(["2 messages from Ada, Bob · 1 sent · working for 1m 30s | 12:09–12:10 PM", 1]);
    await Wait.until(() => expect(feed.rows().at(0)).toBe("2 messages from Ada, Bob · 1 sent · worked for 2s | 12:09–12:10 PM | check"),
      MarkdownWait.coldImport);
  });

  it("says the line works while a reply runs before one that ended", async () => {
    feed.from("Ada", "First.", 9).put(1, "m0", at(LineSteps.ran, 9), MessageStatus.Running, 9).from("Bob", "Second.", 10)
      .put(3, "m2", at(LineSteps.all, 10), MessageStatus.Completed, 10);

    expect(await lineAsync()).toMatch(working);
  });

  it("says how long the line worked, with its check, while an ended reply's background command runs, and the same once the command ends", async () => {
    feed.from("Ada", "First.", 9).put(1, "m0", at(LineSteps.ran, 9), MessageStatus.Completed, 9);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task]));
    await lineAsync();
    const ended = "1 message from Ada · worked for 1s | 12:09 PM | check";
    await Wait.until(() => expect(feed.rows().at(0)).toBe(ended), MarkdownWait.coldImport);
    expect(feed.all(".work-dot")).toHaveLength(0);
    feed.context.emit(EventName.BackgroundTaskUpdated, task.withEnd(BackgroundTaskStatus.Completed, 0, OtherChatsFeed.at(10)).toJson());

    await feed.passAsync(0);

    expect(feed.rows().at(0)).toBe(ended);
  });

  it("says the line works while the reply that an ended background command starts runs", async () => {
    feed.from("Ada", "First.", 9).put(1, "m0", at(LineSteps.ran, 9), MessageStatus.Completed, 9)
      .taskEnded(ProtocolResources.wakeCommandTask, 10, "m1", at(LineSteps.ran, 10), MessageStatus.Running);

    expect(await lineAsync()).toMatch(working);
  });

  it("says neither that the line worked nor how long while a reply after an ended one waits for its turn", async () => {
    feed.from("Ada", "First.", 9).put(1, "m0", at(LineSteps.all, 9), MessageStatus.Completed, 9).from("Bob", "Second.", 10)
      .put(3, "m2", [], MessageStatus.Pending, 10);

    expect(await lineAsync()).toBe("1 message from Ada · 1 sent | 12:09 PM");
  });

  it("says the line works while a reply after an ended one asks for a permission", async () => {
    feed.from("Ada", "First.", 9).put(1, "m0", at(LineSteps.all, 9), MessageStatus.Completed, 9).from("Bob", "Second.", 10)
      .put(3, "m2", at([LineSteps.command], 10), MessageStatus.AwaitingApproval, 10);
    feed.context.answer(MethodName.ApprovalList, () => [approval.toJson()]);

    expect(await lineAsync()).toMatch(working);
  });

  it("keeps the time and the range going across minutes while a reply asks for a permission, and leaves its time to its own row once it ends, also while its command runs", async () => {
    const asked = new BackgroundTask("b2", "c1", "m3", "codex", "npm publish", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(10), null, "");
    const line = "2 messages from Ada, Bob · 1 sent";
    feed.from("Ada", "First.", 9).put(1, "m0", at(LineSteps.all, 9), MessageStatus.Completed, 9).from("Bob", "Second.", 10)
      .put(3, "m2", at([LineSteps.command], 10), MessageStatus.AwaitingApproval, 10);
    feed.context.answer(MethodName.ApprovalList, () => [approval.toJson()]);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([asked]));
    const first = await lineAsync();
    const stops = feed.all("nol-teamrun-work-line .work-stop").length;
    await feed.passAsync(2 * Resources.minuteMilliseconds);
    const later = feed.rows().at(0);
    await feed.putAsync(3, "m2", at([LineSteps.command], 10), MessageStatus.Completed, 10, 12);
    const worked = `${line} · worked for 1s | 12:09–12:10 PM | check`;
    await Wait.until(() => expect(feed.rows().at(0)).toBe(worked), MarkdownWait.coldImport);
    feed.context.emit(EventName.BackgroundTaskUpdated, asked.withEnd(BackgroundTaskStatus.Completed, 0, OtherChatsFeed.at(13)).toJson());
    await feed.passAsync(0);

    expect([first, stops, later, feed.rows().at(0)]).toEqual([`${line} · working for 1m 30s | 12:09–12:10 PM`, 0,
      `${line} · working for 3m 30s | 12:09–12:12 PM`, worked]);
  });
});
