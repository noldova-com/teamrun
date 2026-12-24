/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { zzRegister } from "../../../fixtures/zz-each.fixture";
import { TestBed } from "@angular/core/testing";
import { MessageStatus } from "@noldova/teamrun.protocol";

import { Listed } from "../../../fixtures/listed.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";

zzRegister();

describe("HistoryComponent's rows in view, in a chat with many messages from other chats", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => feed.release());

  const inView = (): readonly HTMLElement[] => {
    const box = Required.of(feed.view.viewport()).getBoundingClientRect();
    return feed.all("[data-nol-row]").filter(t => {
      const { top, bottom, height } = t.getBoundingClientRect();
      return height > 0 && bottom > box.top && top < box.bottom;
    });
  };
  const emptyInView = (): readonly string[] => inView().filter(t => t.style.height !== String.empty).map(t => String(t.dataset["nolRow"]));

  it.each([12, 20])("draws every row in view as the chat opens, as a group of 99 messages after %i groups opens and as it closes again", async groups => {
    const names = ["Bob", "Carol", "Dave"] as const;
    for (let group = 0; group < groups; group++) {
      feed.own(`Question ${String(group)}.`, group).reply(`Answer ${String(group)}.`, group);
      for (let row = 0; row < 100; row++)
        feed.from(Listed.at(names, row % 3), `Report ${String(row)}.`, group);
    }
    feed.own("Build it.", 50).reply("Built.", 50);
    for (let row = 0; row < 99; row++)
      feed.from(Listed.at(names, row % 3), `Last report ${String(row)}.`, 60 + row);

    await feed.openAsync();
    await feed.scrollToEndAsync();
    const closed = inView().length;
    const empty = [emptyInView()];
    await feed.clickAsync(".work-open", feed.all(".work-open").length - 1);
    empty.push(emptyInView());
    await feed.clickAsync(".work-open", feed.all(".work-open").length - 1);
    empty.push(emptyInView());

    expect(empty).toEqual([[], [], []]);
    expect([closed > 1, inView().length > 1]).toEqual([true, true]);
  }, 60_000);

  it("keeps a chat's usual space below its last row with 98 messages waiting, before and after a scroll and once they are answered", async () => {
    const talk = (): void => {
      for (let minute = 0; minute < 8; minute++)
        feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
    };
    const endAsync = async (): Promise<readonly number[]> => {
      await feed.scrollToEndAsync();
      return [Math.abs(Math.round(feed.endSpace(".last-row"))), feed.all(".nol-virtual-list-jump-shown").length];
    };
    talk();
    await feed.openAsync();
    const usual = await endAsync();
    feed.release();
    TestBed.resetTestingModule();

    feed = new OtherChatsFeed();
    talk();
    feed.own("Build it.", 8);
    feed.put(feed.count(), `m${String(feed.count() - 1)}`, [WorkingGroup.testing], MessageStatus.Running, 8);
    const first = feed.count();
    for (let row = 0; row < 98; row++)
      feed.from("Bob", `Report ${String(row)}.`, 9).put(feed.count(), `m${String(feed.count() - 1)}`, [], MessageStatus.Pending, 9);
    await feed.openAsync();
    const spaces = [await endAsync()];
    const waiting = [feed.shownTexts(".work-waiting, .line-waiting")];
    await feed.scrollByAsync(-900);
    const { scrollHeight, clientHeight, scrollTop } = Required.of(feed.view.viewport());
    spaces.push(await endAsync());
    await feed.answerWaitingAsync(first);
    spaces.push(await endAsync());
    waiting.push(feed.shownTexts(".work-waiting, .line-waiting"));

    expect(waiting).toEqual([["98 waiting from Bob"], []]);
    expect(scrollHeight - clientHeight - scrollTop).toBeGreaterThan(500);
    expect(spaces).toEqual([usual, usual, usual]);
  }, 60_000);
});
