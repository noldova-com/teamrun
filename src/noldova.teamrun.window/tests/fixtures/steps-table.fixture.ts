/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { MethodName } from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { Resources } from "../../src/resources";
import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { StepsGroup } from "./steps-group.fixture";
import type { StepsMember } from "./steps-member.fixture";

export class StepsTable {
  private static readonly pageSize: number = 10;

  public static check(mixes: readonly (readonly StepsMember[])[], part: number = 1, parts: number = 1): void {
    const size = [window.innerWidth, window.innerHeight] as const;
    const pages = Array.from({ length: Math.ceil(mixes.length / StepsTable.pageSize) }, (_, index) => index).filter(t => t % parts === part - 1);
    let feed: OtherChatsFeed;

    beforeAll(() => page.viewport(1_000, 14_000));

    afterAll(() => page.viewport(...size));

    beforeEach(() => {
      feed = new OtherChatsFeed();
      feed.view.element().style.height = "200000px";
    });

    afterEach(() => feed.release());

    it.each([true, false].flatMap(isLastTextOnly => pages.map(index => ({ isLastTextOnly, index, first: index * StepsTable.pageSize + 1 }))))(
      "gives each part of the groups from number $first on one row that speaks for it, with its time, work, Copy and Stop, and opens every step, with only the last text shown: $isLastTextOnly",
      async ({ isLastTextOnly, index }) => {
        feed.set(Resources.showLastTextOnlySetting, isLastTextOnly);
        const groups: StepsGroup[] = [];
        for (const members of mixes.slice(index * StepsTable.pageSize, (index + 1) * StepsTable.pageSize))
          groups.push(new StepsGroup(feed, members, groups));
        feed.context.answer(MethodName.ApprovalList, () => groups.flatMap(t => t.approvals).map(t => t.toJson()));
        await feed.openAsync();
        const wrong = groups.flatMap(t => t.differencesIn(feed, groups, isLastTextOnly));
        await StepsGroup.openAllAsync(feed);
        const unreached = groups.flatMap(t => t.unreachedIn(feed, groups));
        const copies = await StepsGroup.copiesAsync(feed, StepsTable.clipboard());
        const stopped = await StepsGroup.stoppedAsync(feed);

        expect(wrong).toEqual([]);
        expect(unreached).toEqual([]);
        expect(copies.toSorted()).toEqual(groups.flatMap(t => t.expectedCopies(isLastTextOnly)).toSorted());
        expect(stopped).toEqual(groups.flatMap(t => t.liveIds));
      }, 60_000);
  }

  private static clipboard(): ClipboardWriterFixture {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new Error("The clipboard is not the fixture's.");
    return writer;
  }
}
