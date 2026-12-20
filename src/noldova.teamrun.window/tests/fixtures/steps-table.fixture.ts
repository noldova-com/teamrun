/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { MessageIdParams, MethodName } from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { Resources } from "../../src/resources";
import { EmulatedMediaFixture } from "./emulated-media.fixture";
import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { StepsGroup } from "./steps-group.fixture";
import type { StepsMember } from "./steps-member.fixture";
import { StepsPointer } from "./steps-pointer.fixture";

export class StepsTable {
  private static readonly pageSize: number = 3;
  private static readonly height: number = 4_200;

  public static check(mixes: readonly (readonly StepsMember[])[]): void {
    const size = [window.innerWidth, window.innerHeight] as const;
    const pages = Array.from({ length: Math.ceil(mixes.length / StepsTable.pageSize) }, (_, index) => index);
    let feed: OtherChatsFeed;
    let pointer: StepsPointer;

    beforeAll(async () => {
      await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
      await page.viewport(1_000, StepsTable.height);
    });

    afterAll(async () => {
      await EmulatedMediaFixture.resetAsync();
      await page.viewport(...size);
    });

    beforeEach(() => {
      feed = new OtherChatsFeed();
      pointer = new StepsPointer(feed.view);
      feed.view.element().style.height = `${StepsTable.height}px`;
      feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
    });

    afterEach(async () => {
      try {
        await pointer.confirmAsync();
      } finally {
        feed.release();
      }
    });

    it.each([true, false].flatMap(isLastTextOnly => pages.map(index => ({ isLastTextOnly, index, first: index * StepsTable.pageSize + 1 }))))(
      "draws the speaking row of each part from group $first on, with its words, Copy, stats and Stop, and opens every step, last text only: $isLastTextOnly",
      async ({ isLastTextOnly, index }) => {
        feed.set(Resources.showLastTextOnlySetting, isLastTextOnly);
        const groups: StepsGroup[] = [];
        for (const members of mixes.slice(index * StepsTable.pageSize, (index + 1) * StepsTable.pageSize))
          groups.push(new StepsGroup(feed, members, groups));
        feed.context.answer(MethodName.ApprovalList, () => groups.flatMap(t => t.approvals).map(t => t.toJson()));
        await feed.openAsync();
        await feed.passAsync(StepsGroup.now * 60_000);
        const wrong = groups.flatMap(t => t.differencesIn(feed, groups, isLastTextOnly));
        expect(wrong).toEqual([]);
        for (const group of groups)
          wrong.push(...await group.toolsDifferAsync(feed, groups, isLastTextOnly, pointer, StepsTable.clipboard()));
        await StepsGroup.openAllAsync(feed, pointer);
        const unreached = groups.flatMap(t => t.unreachedIn(feed, groups));
        for (const group of groups)
          wrong.push(...await group.stopsDifferAsync(feed, groups, isLastTextOnly, pointer));

        expect(wrong).toEqual([]);
        expect(unreached).toEqual([]);
      }, 60_000);
  }

  private static clipboard(): ClipboardWriterFixture {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new Error("The clipboard is not the fixture's.");
    return writer;
  }
}
