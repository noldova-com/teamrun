/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, EventName, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a message sent into the second reply under a name", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true);
  });

  afterEach(() => feed.release());

  it("shows the answer once, under the message, and not on the live line, which then goes on with the next step", async () => {
    const text = (sequence: number, body: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, body, null, OtherChatsFeed.at(minute));
    const ran = LineSteps.timed(LineSteps.ran, 2);
    const answered = [...ran, text(3, "Yes, short.", 4)];
    feed.own("Go.", 0).reply("Done.", 1).put(2, "m0", ran, MessageStatus.Running, 2);
    await feed.openAsync();
    const shown = (): readonly string[] => feed.all(".nol-markdown-view").filter(t => t.checkVisibility()).map(t => t.textContent.trim());
    const live = (): readonly string[] => feed.shownTexts(".activity-step-title");

    feed.steer("Keep it short.", 3, "m2");
    feed.context.emit(EventName.MessageCreated, feed.messageAt(3).toJson());
    await feed.putAsync(2, "m0", answered, MessageStatus.Running, 2);
    await Wait.until(() => expect([shown(), live()]).toEqual([["Go.", "Done.", "Keep it short.", "Yes, short."], []]));

    await feed.putAsync(2, "m0", [...answered, new MessageDetail(4, DetailKind.Command, "> git status", { tool: "Bash", toolUseId: "b2" }, OtherChatsFeed.at(5))],
      MessageStatus.Running, 2);
    await Wait.until(() => expect([shown(), live()]).toEqual([["Go.", "Done.", "Keep it short.", "Yes, short."], [expect.stringContaining("git status")]]));
  });
});
