/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { SampleData } from "./sample-data.fixture";
import { WorkingGroup } from "./working-group.fixture";

export class StepsGroup {
  private static readonly closed: string = "[aria-expanded=false]:not([aria-haspopup], .stats-button, .line-waiting)";

  public static readonly kinds: readonly string[] = ["a reply with steps", "a reply without steps", "a wake", "a reply under another chat's line",
    "a reply under its own command's line", "a reply to another chat's message"];

  private readonly steps: Map<string, string> = new Map();
  private readonly firstId: string;

  public readonly length: number;

  public constructor(feed: OtherChatsFeed, members: readonly string[], isRunning: boolean, before: readonly StepsGroup[]) {
    const name = `g${before.length}`;
    let sequence = before.reduce((sum, t) => sum + t.length, 0);
    const own = sequence;
    this.firstId = `m${own}`;
    feed.own(`Next ${name}.`, 0);
    let origin = this.firstId;
    for (const [index, member] of members.entries()) {
      const isLast = index === members.length - 1;
      const status = isLast && isRunning ? MessageStatus.Running : MessageStatus.Completed;
      const step = (at: number, place: string): MessageDetail => {
        const word = `${name}r${index}s${this.steps.size}x`;
        this.steps.set(word, `${members.join(", ")}: ${place} of reply ${index + 1}`);
        return new MessageDetail(at, DetailKind.Command, `> echo ${word}\nDone.`, { tool: "Bash", toolUseId: word }, SampleData.timestamp);
      };
      const text = (at: number): MessageDetail => SampleData.detail(at, DetailKind.Text, `Part ${index + 1} of ${name} is done.`);
      sequence++;
      if (member === StepsGroup.kinds[3] || member === StepsGroup.kinds[5])
        feed.from("Bob", "Any news?", 0);
      else if (member === StepsGroup.kinds[4])
        feed.put(sequence, origin, [WorkingGroup.woke, step(1, "line"), SampleData.detail(2, DetailKind.Text, "")], MessageStatus.Completed, 0);
      else
        sequence--;
      sequence++;
      if (member === StepsGroup.kinds[1])
        feed.put(sequence, this.firstId, [text(0)], status, 0);
      else if (member === StepsGroup.kinds[2])
        feed.put(sequence, origin, [WorkingGroup.woke, step(1, "first step"), step(2, "second step"), text(3)], status, 0);
      else
        feed.put(sequence, member === StepsGroup.kinds[5] ? `m${sequence - 1}` : this.firstId, [step(0, "first step"), step(1, "second step"), text(2)], status, 0);
      origin = `m${sequence}`;
    }
    this.length = sequence - own + 1;
  }

  public static async openAllAsync(feed: OtherChatsFeed, groups: readonly StepsGroup[]): Promise<void> {
    const clicked = new WeakSet<Element>();
    for (let round = 0; round < 40; round++) {
      const next = groups.map(t => t.rowsIn(feed, groups).flatMap(row => [...row.querySelectorAll<HTMLElement>(StepsGroup.closed)]).find(u => !clicked.has(u)))
        .filter(t => !Object.isUndefined(t));
      if (next.length === 0)
        return;
      for (const closed of next) {
        clicked.add(closed);
        closed.click();
      }
      await feed.view.settleAsync();
    }
  }

  public unreachedIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): readonly string[] {
    const shown = this.rowsIn(feed, groups).map(t => t.innerText).join(" ");
    if (shown.length === 0)
      return [`nothing of ${this.firstId}'s group is drawn`];
    return [...this.steps].filter(([word]) => !shown.includes(word)).map(([, place]) => place);
  }

  private rowsIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): readonly HTMLElement[] {
    const rows = feed.all(".nol-virtual-list-row");
    const startOf = (group: StepsGroup | undefined): number => Object.isUndefined(group) ? rows.length
      : rows.findIndex(t => !Object.isNull(t.querySelector(`[data-message-id=${group.firstId}]`)) || t.matches(`[data-message-id=${group.firstId}]`));
    return rows.slice(startOf(this), startOf(groups[groups.indexOf(this) + 1]));
  }
}
