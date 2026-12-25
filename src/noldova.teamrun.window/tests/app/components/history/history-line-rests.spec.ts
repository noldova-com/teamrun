/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { DetailKind, MessageAttachment, MessageDetailsPageParams, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with replies that came without their earlier steps", () => {
  let feed: OtherChatsFeed;
  const asked = (): string[] => feed.context.allParametersOf(MethodName.MessageDetailsPage).map(t => MessageDetailsPageParams.fromJson(t).messageId);

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]).own("Build it.", 0);
    feed.context.answer(MethodName.MessageDetailsPage, t => feed.messageAt(Number(MessageDetailsPageParams.fromJson(t).messageId.slice(1)))
      .withDetails([]).withFiles(null).toJson());
  });

  afterEach(() => feed.release());

  it("reads the earlier steps of the replies on a line only once the person opens it", async () => {
    feed.from("Bob", "First.", 1).replyWith(LineSteps.timed(LineSteps.ran, 1), 1).leaveOutSteps();
    await feed.openAsync();
    const closed = asked();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(asked()).toEqual(["m2"]));

    expect(closed).toEqual([]);
  });

  it("reads the earlier steps of a line again after a failed read, once the person opens it again or the chat is read again", async () => {
    let isFailing = true;
    feed.context.answer(MethodName.MessageDetailsPage, t => isFailing
      ? Promise.reject(new RuntimeRequestException(FailureCode.Unavailable, "The runtime is restarting."))
      : feed.messageAt(Number(MessageDetailsPageParams.fromJson(t).messageId.slice(1))).withDetails([]).withFiles(null).toJson());
    feed.from("Bob", "First.", 1).replyWith(LineSteps.timed(LineSteps.ran, 1), 1).leaveOutSteps();
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.view.store().hasUnreadRest("m2")).toBe(true));
    await feed.clickAsync(".work-open");
    const closed = asked();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(asked()).toEqual(["m2", "m2"]));
    await Wait.until(() => expect(feed.view.store().hasUnreadRest("m2")).toBe(true));
    isFailing = false;
    await feed.view.store().resync();
    await Wait.until(() => expect(asked()).toEqual(["m2", "m2", "m2"]));

    expect(closed).toEqual(["m2"]);
    expect(feed.view.store().hasUnreadRest("m2")).toBe(false);
  });

  it("reads the earlier steps of a reply that another chat started and that shows as a row of its own", async () => {
    feed.awaits("m2").from("Bob", "First.", 1).put(2, "m1", [SampleData.detail(0, DetailKind.Text, "Done.")], MessageStatus.Completed, 1)
      .attach(2, [new MessageAttachment("a.png", "image/png", 10, "D:/a.png")]).leaveOutSteps();
    await feed.openAsync();
    await Wait.until(() => expect(asked()).toEqual(["m2"]));

    expect(feed.messageIds()).toContain("m2");
  });
});
