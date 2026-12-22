/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";

describe("HistoryComponent with the focus on a line's button", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]);
  });

  afterEach(() => {
    SizedChat.paint(TextSizeCase.default);
    feed.release();
  });

  const steps = LineSteps.timed(LineSteps.ran, 9);
  const saying = (text: string): readonly MessageDetail[] => [...steps, SampleData.detail(3, DetailKind.Text, text)];
  const focusLine = (): HTMLElement => {
    const button = Required.of(feed.all("nol-teamrun-work-line .work-open").at(-1));
    button.focus({ preventScroll: true });
    return button;
  };
  const focusedWords = (): string => Required.of(document.activeElement).textContent.replaceAll(/\s+/gu, " ").trim();
  const rowOfFocus = (): string | null | undefined => document.activeElement?.closest(Resources.listRowSelector)?.getAttribute(Resources.listRowAttribute);
  const chat = (status: MessageStatus): OtherChatsFeed => {
    for (let minute = 0; minute < 6; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
    return feed.from("Bob", "The notes are ready.", 9).put(13, "m12", saying("It starts"), status, 9).from("Cy", "The patch is ready.", 9);
  };

  it.each([12, 13, 18].flatMap(size => [0, 120].flatMap(up => [true, false].map(opens => ({ size, up, opens })))))(
    "keeps the focus on the group's button while the reply above grows and ends, at $size px, $up px up, opened $opens", async ({ size, up, opens }) => {
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      await chat(MessageStatus.Running).reply("Noted, Cy.", 9).openAsync();
      await feed.scrollToEndAsync();
      await feed.scrollByAsync(-up);
      const button = focusLine();
      if (opens)
        button.click();
      const held: boolean[] = [];
      for (const text of ["It starts and", "It starts and goes", "It starts and goes on."]) {
        await feed.putAsync(13, "m12", saying(text), MessageStatus.Running, 9);
        held.push(document.activeElement === button);
      }
      await feed.putAsync(13, "m12", saying("It starts and goes on."), MessageStatus.Completed, 9);

      expect([held, focusedWords(), document.activeElement?.matches(".activity-toggle"), rowOfFocus()])
        .toEqual([[true, true, true], expect.stringContaining("2 messages from Bob, Cy"), true, "11"]);
    });

  it("moves the focus to the line that takes the focused one in", async () => {
    feed.set(Resources.showLastTextOnlySetting, false);
    await chat(MessageStatus.Completed).reply("Noted, Cy.", 9).openAsync();
    await feed.scrollToEndAsync();
    focusLine();

    await feed.putAsync(13, "m12", saying("It starts"), MessageStatus.Running, 9);

    expect([focusedWords(), document.activeElement?.matches(".work-open")]).toEqual([expect.stringContaining("2 messages from Bob, Cy"), true]);
  });

  it("moves the focus to the message right after the group when the group's new place isn't drawn", async () => {
    const long = "A long answer. ".repeat(2000);
    feed.own("Go.", 1).from("Bob", "The notes are ready.", 9).reply(long, 9).from("Mira", "The plan is ready.", 9).reply(long, 9);
    feed.from("Cy", "The patch is ready.", 9).put(6, "m5", saying("It starts"), MessageStatus.Running, 9);
    await feed.from("Dan", "The build is ready.", 9).reply("Noted, Dan.", 9).openAsync();
    await feed.scrollToEndAsync();
    focusLine();
    const isDrawn = feed.all('[data-nol-row="2"] .activity-toggle').length > 0;

    await feed.putAsync(6, "m5", saying("It starts"), MessageStatus.Completed, 9);

    expect([isDrawn, document.activeElement?.getAttribute("role"), rowOfFocus()]).toEqual([false, "article", "6"]);
  });

  it("leaves the focus where the person put it", async () => {
    await chat(MessageStatus.Running).reply("Noted, Cy.", 9).openAsync();
    await feed.scrollToEndAsync();
    const button = focusLine();
    const copy = Required.of(feed.all(".nol-message-copy")[0]);
    copy.focus({ preventScroll: true });

    await feed.putAsync(13, "m12", saying("It starts"), MessageStatus.Completed, 9);

    expect([document.activeElement === copy, button.isConnected]).toEqual([true, false]);
  });
});
