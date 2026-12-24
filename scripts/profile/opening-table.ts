/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { OpeningChat } from "./opening-chat.ts";
import { OpeningTimes } from "./opening-times.ts";
import { ProfileException } from "./profile.exception.ts";

export class OpeningTable {
  public static readonly FIRST: string = "first opening";
  public static readonly AGAIN: string = "opening again";
  public static readonly JUMP: string = "jump to the first message";
  private static readonly ACTIONS: readonly string[] = [OpeningTable.FIRST, OpeningTable.AGAIN, OpeningTable.JUMP];

  private readonly released: string;
  private readonly times: ReadonlyMap<string, OpeningTimes>;

  public constructor(released: string) {
    this.released = released;
    const times = new Map<string, OpeningTimes>();
    for (const isReleased of [true, false])
      for (const chat of OpeningChat.ALL)
        for (const action of OpeningTable.ACTIONS)
          times.set(OpeningTable.keyOf(isReleased, chat, action), new OpeningTimes());
    this.times = times;
  }

  public add(isReleased: boolean, chat: OpeningChat, action: string, milliseconds: number | null): void {
    this.timesOf(isReleased, chat, action).add(milliseconds);
  }

  public get isHoldingRelease(): boolean {
    return this.unmeasured.length > 0 || this.slower.length > 0;
  }

  public get verdict(): string {
    const lines = [
      ...OpeningTable.sentence("Not measured, since neither version showed the newest message, so it holds the release", this.unmeasured),
      ...OpeningTable.sentence("Clearly slower, so it holds the release", this.slower),
      ...OpeningTable.sentence("Not compared, since neither version reached the first message in time", this.uncompared)
    ];
    return (this.isHoldingRelease ? lines : ["Nothing that was compared is clearly slower.", ...lines]).join("\n");
  }

  private get slower(): readonly string[] {
    return this.namesOf(OpeningTable.ACTIONS, (chat, t) => this.isSlower(chat, t));
  }

  private get unmeasured(): readonly string[] {
    return this.namesOf([OpeningTable.FIRST, OpeningTable.AGAIN], (chat, t) => this.isReachedByNeither(chat, t));
  }

  private get uncompared(): readonly string[] {
    return this.namesOf([OpeningTable.JUMP], (chat, t) => this.isReachedByNeither(chat, t));
  }

  public toString(): string {
    const rows = OpeningChat.ALL.flatMap(chat => OpeningTable.ACTIONS.map(t =>
      `| ${chat.pairs * 2} messages | ${t} | ${this.timesOf(true, chat, t)} | ${this.timesOf(false, chat, t)} | `
      + `${this.markOf(chat, t)} |`));
    return [`| Chat | Median (slowest) of | ${this.released} | this version | |`, "| --- | --- | --- | --- | --- |", ...rows].join("\n");
  }

  private markOf(chat: OpeningChat, action: string): string {
    if (this.isReachedByNeither(chat, action))
      return "not compared";
    return this.isSlower(chat, action) ? "clearly slower" : "";
  }

  private namesOf(actions: readonly string[], matches: (chat: OpeningChat, action: string) => boolean): readonly string[] {
    return OpeningChat.ALL.flatMap(chat => actions.filter(t => matches(chat, t)).map(t => `${chat.pairs * 2} messages, ${t}`));
  }

  private isReachedByNeither(chat: OpeningChat, action: string): boolean {
    return !this.timesOf(true, chat, action).isReached && !this.timesOf(false, chat, action).isReached;
  }

  private isSlower(chat: OpeningChat, action: string): boolean {
    return this.timesOf(false, chat, action).isClearlySlowerThan(this.timesOf(true, chat, action));
  }

  private timesOf(isReleased: boolean, chat: OpeningChat, action: string): OpeningTimes {
    const times = this.times.get(OpeningTable.keyOf(isReleased, chat, action));
    if (Object.isUndefined(times))
      throw new ProfileException(`The table has no row for "${action}".`);
    return times;
  }

  private static sentence(start: string, names: readonly string[]): readonly string[] {
    return names.length === 0 ? [] : [`${start}: ${names.join("; ")}.`];
  }

  private static keyOf(isReleased: boolean, chat: OpeningChat, action: string): string {
    return `${isReleased} ${chat.name} ${action}`;
  }
}
