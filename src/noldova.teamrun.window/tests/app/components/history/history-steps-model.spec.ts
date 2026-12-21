/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EventName } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { StepsGroup } from "../../../fixtures/steps-group.fixture";
import { StepsMember } from "../../../fixtures/steps-member.fixture";
import { StepsModel } from "../../../fixtures/steps-model.fixture";

describe("HistoryComponent's model of the parts of a group of replies", () => {
  const plain = StepsMember.ended.filter(t => t.name.endsWith(" with steps") || t.name.endsWith(" with text only"));
  const lasts = [...plain, ...StepsMember.checked, ...StepsMember.running.filter(t => t.hasSteps && !t.isOther && !t.isLate), ...StepsMember.asking];
  const pairs = StepsMember.ended.flatMap(first => StepsMember.all.map(last => [first, last]));
  const threes = plain.flatMap(first => plain.flatMap(second => lasts.map(last => [first, second, last])));
  const asks = (mix: readonly StepsMember[]): boolean => mix.some(t => t.isAsking);
  let feed: OtherChatsFeed;

  beforeEach(async () => {
    feed = new OtherChatsFeed();
    feed.view.element().style.height = "120px";
    await feed.own("Start.", 0).reply("Done.", 1).openAsync();
  });

  afterEach(() => feed.release());

  it.each([true, false].flatMap(isLastTextOnly => [
    { kind: "two replies", mixes: pairs.filter(t => !asks(t)), count: 4_032, batch: 50, isLastTextOnly },
    { kind: "two replies, the last waiting for permission", mixes: pairs.filter(t => asks(t)), count: 288, batch: 288, isLastTextOnly },
    { kind: "three replies", mixes: threes.filter(t => !asks(t)), count: 4_320, batch: 50, isLastTextOnly },
    { kind: "three replies, the last waiting for permission", mixes: threes.filter(t => asks(t)), count: 864, batch: 864, isLastTextOnly }
  ]))(
    "gives each part of every group of $kind one row that speaks for it, with its running replies, Copy, stats, time, count, last text only: $isLastTextOnly",
    ({ mixes, count, batch, isLastTextOnly }) => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly);
      const model = new StepsModel(feed);
      const wrong: string[] = [];
      for (let first = 0; first < mixes.length; first += batch) {
        feed.clear();
        const groups: StepsGroup[] = [];
        for (const members of mixes.slice(first, first + batch))
          groups.push(new StepsGroup(feed, members, groups));
        feed.showAll();
        groups.flatMap(t => t.approvals).forEach(t => feed.context.emit(EventName.ApprovalCreated, t.toJson()));
        for (const group of groups) {
          const [shown, expected] = [model.speakersIn(group.start, group.start + group.length), group.expectedSpeakers(isLastTextOnly)].map(t => t.join("\n"));
          if (shown !== expected)
            wrong.push(`${group.name}:\n${shown}\nnot\n${expected}`);
          const [counted, folded] = [model.countsIn(group.start, group.start + group.length), group.expectedCounts(isLastTextOnly)].map(t => t.join("\n"));
          if (isLastTextOnly && counted !== folded)
            wrong.push(`${group.name}, the name rows' counts:\n${counted}\nnot\n${folded}`);
        }
      }

      expect(mixes).toHaveLength(count);
      expect(wrong.slice(0, 10)).toEqual([]);
    }, 60_000);
});
