/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OpeningChat } from "./opening-chat.ts";
import { OpeningTimes } from "./opening-times.ts";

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

  public get slower(): readonly string[] {
    return OpeningChat.ALL.flatMap(chat => OpeningTable.ACTIONS.filter(t => this.isSlower(chat, t)).map(t => `${chat.pairs * 2} messages, ${t}`));
  }

  public toString(): string {
    const rows = OpeningChat.ALL.flatMap(chat => OpeningTable.ACTIONS.map(t =>
      `| ${chat.pairs * 2} messages | ${t} | ${this.timesOf(true, chat, t)} | ${this.timesOf(false, chat, t)} | `
      + `${this.isSlower(chat, t) ? "clearly slower" : ""} |`));
    return [`| Chat | Median (slowest) of | ${this.released} | this version | |`, "| --- | --- | --- | --- | --- |", ...rows].join("\n");
  }

  private isSlower(chat: OpeningChat, action: string): boolean {
    return this.timesOf(false, chat, action).isClearlySlowerThan(this.timesOf(true, chat, action));
  }

  private timesOf(isReleased: boolean, chat: OpeningChat, action: string): OpeningTimes {
    return this.times.get(OpeningTable.keyOf(isReleased, chat, action))!;
  }

  private static keyOf(isReleased: boolean, chat: OpeningChat, action: string): string {
    return `${isReleased} ${chat.name} ${action}`;
  }
}
