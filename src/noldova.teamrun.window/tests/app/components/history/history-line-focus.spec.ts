/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Injector } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DetailKind, EventName, type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { VirtualListAlign } from "@noldova/ui.components.angular";

import { Resources } from "../../../../src/resources";
import { FocusFrames } from "../../../fixtures/focus-frames.fixture";
import { InactiveWindow } from "../../../fixtures/inactive-window.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";

describe("HistoryComponent with the focus on a line's button", () => {
  let feed: OtherChatsFeed;
  let inactive: InactiveWindow;

  beforeEach(() => {
    inactive = new InactiveWindow();
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]);
  });

  afterEach(() => {
    inactive.release();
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
      const frames = new FocusFrames(t => t === button ? "the group" : t?.matches('[data-nol-row="11"] .activity-toggle') === true ? "the name row" : `lost to ${String(t?.tagName)}`);
      try {
        for (const text of ["It starts and", "It starts and goes", "It starts and goes on."]) {
          await feed.putAsync(13, "m12", saying(text), MessageStatus.Running, 9);
          held.push(document.activeElement === button);
        }
        await feed.putAsync(13, "m12", saying("It starts and goes on."), MessageStatus.Completed, 9);
      }
      finally {
        await frames.stopAsync();
      }

      expect([held, [...new Set(frames.seen)], focusedWords()]).toEqual([[true, true, true], ["the group", "the name row"], expect.stringContaining("2 messages from Bob, Cy")]);
      expect(frames.seen.length).toBeGreaterThan(held.length);
    });

  it("moves the focus to the line that takes the focused one in", async () => {
    feed.set(Resources.showLastTextOnlySetting, false);
    await chat(MessageStatus.Completed).reply("Noted, Cy.", 9).openAsync();
    await feed.scrollToEndAsync();
    focusLine();

    await feed.putAsync(13, "m12", saying("It starts"), MessageStatus.Running, 9);

    expect([focusedWords(), document.activeElement?.matches(".work-open")]).toEqual([expect.stringContaining("2 messages from Bob, Cy"), true]);
  });

  it("moves the focus to that line also when the list draws its rows before the window looks for the focus", async () => {
    feed.set(Resources.showLastTextOnlySetting, false);
    await chat(MessageStatus.Completed).reply("Noted, Cy.", 9).openAsync();
    await feed.scrollToEndAsync();
    const button = focusLine();

    feed.put(13, "m12", saying("It starts"), MessageStatus.Running, 9);
    feed.context.emit(EventName.MessageUpdated, feed.messageAt(13).toJson());
    feed.view.drawListFirst();
    const isDrawn = button.isConnected;
    await feed.view.settleAsync();

    expect([isDrawn, focusedWords(), document.activeElement?.matches(".work-open")]).toEqual([false, expect.stringContaining("2 messages from Bob, Cy"), true]);
  });

  it("moves the focus to that line also when it took the focused one in while the window wasn't active, once the window is active again", async () => {
    feed.set(Resources.showLastTextOnlySetting, false);
    await chat(MessageStatus.Completed).reply("Noted, Cy.", 9).openAsync();
    await feed.scrollToEndAsync();
    const button = focusLine();
    inactive.leave();

    await feed.putAsync(13, "m12", saying("It starts"), MessageStatus.Running, 9);
    const meanwhile = [button.isConnected, document.activeElement === document.body];
    inactive.return();

    expect([meanwhile, focusedWords(), document.activeElement?.matches(".work-open")]).toEqual([[false, true], expect.stringContaining("2 messages from Bob, Cy"), true]);
  });

  it("moves the focus to the button of a line that an earlier page made longer, once that line takes the focused one in", async () => {
    feed.set(Resources.showLastTextOnlySetting, false).holdEarlier();
    const page = Resources.messagePageSize;
    for (let index = 0; index < page - 1; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "The notes are ready.", 9).from("Mira", "The plan is ready.", 9).put(page + 1, `m${String(page)}`, saying("It starts"), MessageStatus.Completed, 9);
    feed.from("Cy", "The patch is ready.", 9);
    for (let index = 0; index < page - 3; index++)
      feed.own("After.", 9);
    await feed.openAsync();
    feed.view.list().reveal(page, VirtualListAlign.Start);
    await feed.view.settleAsync();
    await feed.readEarlierAsync();
    focusLine();
    const from = [rowOfFocus(), feed.all(".work-open").length];

    await feed.putAsync(page + 1, `m${String(page)}`, saying("It starts"), MessageStatus.Running, 9);

    expect([from, focusedWords(), document.activeElement?.matches(".work-open"), rowOfFocus()])
      .toEqual([[String(page + 2), 2], expect.stringContaining("3 messages from Bob, Mira, Cy"), true, String(page)]);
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

  it.each(["a button of the chat", "another list", "a row of another list"])("leaves the focus on %s when it went there as the group's button left", async name => {
    await chat(MessageStatus.Running).reply("Noted, Cy.", 9).openAsync();
    await feed.scrollToEndAsync();
    const other = document.createElement("div");
    other.innerHTML = '<div class="nol-virtual-list-viewport" tabindex="-1"><div role="article" tabindex="-1">Another chat.</div></div>';
    document.body.append(other);
    const place = Required.of(name === "a button of the chat" ? feed.all(".nol-message-copy")[0]
      : other.querySelector<HTMLElement>(name === "another list" ? ".nol-virtual-list-viewport" : "[role=article]"));
    const button = focusLine();
    const seen: boolean[] = [];
    afterNextRender({
      earlyRead: () => {
        seen.push(button.isConnected);
        place.focus({ preventScroll: true });
      }
    }, { injector: TestBed.inject(Injector) });

    try {
      await feed.putAsync(13, "m12", saying("It starts"), MessageStatus.Completed, 9);

      expect([seen, document.activeElement === place]).toEqual([[false], true]);
    }
    finally {
      other.remove();
    }
  });
});
