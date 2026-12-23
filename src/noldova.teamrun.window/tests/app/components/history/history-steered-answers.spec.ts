/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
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
    await Wait.until(() => expect([shown(), live()]).toEqual([["Go.", "Done.", "Keep it short.", "Yes, short."], ["Running a command"]]));
  });

  it("keeps both an early line and the answer a tool gave later, and folds the text in between", async () => {
    const text = (sequence: number, body: string, minute: number, payload: JsonObject | null = null): MessageDetail =>
      new MessageDetail(sequence, DetailKind.Text, body, payload, OtherChatsFeed.at(minute));
    feed.own("Go.", 0).reply("Done.", 1)
      .put(2, "m0", [...LineSteps.timed(LineSteps.ran, 2), text(3, "Looking.", 4), text(4, "Halfway.", 5), text(5, "Yes, short.", 6, { answersPerson: true }),
        text(6, "All done.", 7)], MessageStatus.Completed, 2)
      .steer("Keep it short.", 3, "m2");
    await feed.openAsync();

    await Wait.until(() => expect(feed.all(".nol-markdown-view").filter(t => t.checkVisibility()).map(t => t.textContent.trim()))
      .toEqual(["Go.", "Done.", "Keep it short.", "Looking.", "Yes, short.", "All done."]));
  });

  it("keeps a paragraph's space between the answer and the reply's last text once it ended", async () => {
    const text = (sequence: number, body: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, body, null, OtherChatsFeed.at(minute));
    feed.own("Go.", 0).reply("Done.", 1)
      .put(2, "m0", [...LineSteps.timed(LineSteps.ran, 2), text(3, "Yes, short.", 4), text(4, "First part.\n\nSecond part.", 5)], MessageStatus.Completed, 2)
      .steer("Keep it short.", 3, "m2");
    await feed.openAsync();
    const boxOf = (selector: string, words: string): DOMRect =>
      feed.all(selector).find(t => t.checkVisibility() && t.textContent.trim() === words)?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);

    await Wait.until(() => {
      const answer = boxOf(".nol-markdown-view", "Yes, short.");
      const first = boxOf(".nol-markdown-paragraph", "First part.");
      const second = boxOf(".nol-markdown-paragraph", "Second part.");
      expect(first.top - answer.bottom).toBeCloseTo(second.bottom - first.top - 2 * answer.height, 0);
    });
  });
});
