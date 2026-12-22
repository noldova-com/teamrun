/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../src/resources";
import { OtherChatsFeed } from "./other-chats-feed.fixture";

export class StepsWork {
  public readonly id: string;
  public readonly seconds: number;
  private readonly input: number;
  private readonly output: number;

  public constructor(feed: OtherChatsFeed, sequence: number, private readonly minute: number, index: number,
    public readonly isLive: boolean, public readonly hasSteps: boolean,
    private readonly isEmpty: boolean = false) {
    this.id = `m${sequence}`;
    this.seconds = 2 ** index;
    this.input = 2 * 2 ** index;
    this.output = 256 * 2 ** index;
    feed.measured(this.input, this.output);
    if (!isLive)
      feed.lasted(this.seconds);
  }

  public get endedAt(): string {
    return new Date(Date.parse(OtherChatsFeed.at(this.minute)) + this.seconds * 1_000).toISOString();
  }

  public static workedFor(works: readonly StepsWork[]): string {
    const ended = works.filter(t => !t.isLive);
    return ended.some(t => t.hasSteps) ? Resources.formatDuration(StepsWork.sum(ended, t => t.seconds) * 1_000) : String.empty;
  }

  public static wordsOf(works: readonly StepsWork[], now: number): string {
    const live = works.filter(t => t.isLive);
    const seconds = live.length === 0 ? StepsWork.sum(works, t => t.seconds) : (now - Math.min(...works.map(t => t.minute))) * 60;
    const worked = Resources.formatDuration(seconds * 1_000);
    return live.length === 0 ? `Worked for ${worked}` : live.some(t => t.isEmpty) ? `Thinking\u2026 ${worked}` : `Working for ${worked}`;
  }

  public static statsOf(works: readonly StepsWork[]): readonly string[] {
    const ended = works.filter(t => !t.isLive);
    const share = ended.length === works.length ? String.empty : Resources.formatReportedShare(ended.length, works.length);
    return [`Tokens in: ${StepsWork.count(StepsWork.sum(works, t => t.input))}`, `Tokens out: ${StepsWork.count(StepsWork.sum(works, t => t.output))}`,
      `Time worked: ${Resources.formatDuration(StepsWork.sum(ended, t => t.seconds) * 1_000)}${share}`, "Model: gpt-5 \u00b7 high",
      ...works.length === 1 ? [] : works.map(t => `${StepsWork.clock(t.minute)} PM: ${[`${StepsWork.count(t.input)} tokens in`,
        `${StepsWork.count(t.output)} tokens out`,
        ...t.isLive ? [] : [Resources.formatDuration(t.seconds * 1_000)]].join(" \u00b7 ")}`)];
  }

  public static clock(minute: number): string {
    return `${minute < 60 ? 12 : 1}:${String(minute % 60).padStart(2, "0")}`;
  }

  private static count(value: number): string {
    return value.toLocaleString("en-US");
  }

  private static sum(works: readonly StepsWork[], read: (work: StepsWork) => number): number {
    return works.reduce((total, t) => total + read(t), 0);
  }
}
