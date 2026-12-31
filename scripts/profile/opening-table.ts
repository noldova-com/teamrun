/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IOpeningSight } from "./interfaces/i-opening-sight.ts";
import { OpeningBuilds } from "./opening-builds.ts";
import { OpeningChanges } from "./opening-changes.ts";
import { OpeningChat } from "./opening-chat.ts";
import { ProfileException } from "./profile.exception.ts";

export class OpeningTable {
  public static readonly FIRST: string = "first opening";
  public static readonly AGAIN: string = "opening again";
  public static readonly KEPT: string = "opening at a kept place";
  public static readonly JUMP: string = "jump to the first message";

  private readonly released: string;
  private readonly times: ReadonlyMap<string, OpeningBuilds>;
  private readonly lasts: ReadonlyMap<string, OpeningBuilds>;
  private readonly changes: ReadonlyMap<string, OpeningChanges>;

  public constructor(released: string) {
    this.released = released;
    const keys = [true, false].flatMap(t => OpeningChat.ALL.flatMap(chat => OpeningTable.actionsOf(chat).map(action => OpeningTable.keyOf(t, chat, action))));
    this.times = new Map(keys.map((t): [string, OpeningBuilds] => [t, new OpeningBuilds()]));
    this.lasts = new Map(keys.map((t): [string, OpeningBuilds] => [t, new OpeningBuilds()]));
    this.changes = new Map(keys.map((t): [string, OpeningChanges] => [t, new OpeningChanges()]));
  }

  public static actionsOf(chat: OpeningChat): readonly string[] {
    return [...OpeningTable.openingsOf(chat), OpeningTable.JUMP];
  }

  public add(isReleased: boolean, build: number, chat: OpeningChat, action: string, { shown, last, changes }: IOpeningSight): void {
    const key = OpeningTable.keyOf(isReleased, chat, action);
    OpeningTable.rowOf(this.times, key).add(build, shown);
    OpeningTable.rowOf(this.lasts, key).add(build, Object.isNull(shown) ? null : last);
    OpeningTable.rowOf(this.changes, key).add(changes);
  }

  public get isHoldingRelease(): boolean {
    return this.unmeasured.length > 0 || this.slower.length > 0 || this.restless.length > 0;
  }

  public get verdict(): string {
    const lines = [
      ...OpeningTable.sentence("Not measured, since neither version showed the message, so it holds the release", this.unmeasured),
      ...OpeningTable.sentence("Clearly slower, so it holds the release", this.slower),
      ...OpeningTable.sentence("Changes more often after it shows, so it holds the release", this.restless),
      ...OpeningTable.sentence("Slower, but one of a version's two builds reached it too seldom to compare them, so run this again", this.undecided),
      ...OpeningTable.sentence("Not compared, since neither version reached the first message in time", this.uncompared)
    ];
    return (this.isHoldingRelease ? lines : ["Nothing that was compared is clearly slower or changes more often.", ...lines]).join("\n");
  }

  public toString(): string {
    const rows = OpeningChat.ALL.flatMap(chat => OpeningTable.actionsOf(chat).flatMap(t => [
      this.lineOf(chat, t, this.times, this.markOf(chat, t)),
      ...t === OpeningTable.JUMP ? [] : [
        this.lineOf(chat, OpeningTable.lastOf(t), this.lasts, this.markIn(this.lasts, chat, t), t),
        this.lineOf(chat, `${t}, changes after it shows`, this.changes, this.isRestless(chat, t) ? "more changes" : "", t)
      ]
    ]));
    return [`| Chat | Median (slowest, or most) of | ${this.released} | this version | Between the two builds of ${this.released}, of this version | |`, "| --- | --- | --- | --- | --- | --- |", ...rows].join("\n");
  }

  private get slower(): readonly string[] {
    return OpeningChat.ALL.flatMap(chat => OpeningTable.actionsOf(chat).flatMap(t => [
      ...this.isSlower(chat, t) ? [t] : [], ...t !== OpeningTable.JUMP && this.isLastSlower(chat, t) ? [OpeningTable.lastOf(t)] : []
    ]).map(t => OpeningTable.nameOf(chat, t)));
  }

  private get undecided(): readonly string[] {
    return OpeningChat.ALL.flatMap(chat => OpeningTable.actionsOf(chat).flatMap(t => [
      ...OpeningTable.isUndecidedIn(this.times, chat, t) ? [t] : [],
      ...t !== OpeningTable.JUMP && OpeningTable.isUndecidedIn(this.lasts, chat, t) ? [OpeningTable.lastOf(t)] : []
    ]).map(t => OpeningTable.nameOf(chat, t)));
  }

  private get restless(): readonly string[] {
    return OpeningTable.namesOf(t => OpeningTable.openingsOf(t), (chat, t) => this.isRestless(chat, t));
  }

  private get unmeasured(): readonly string[] {
    return OpeningTable.namesOf(t => OpeningTable.openingsOf(t), (chat, t) => this.isReachedByNeither(chat, t));
  }

  private get uncompared(): readonly string[] {
    return OpeningTable.namesOf(() => [OpeningTable.JUMP], (chat, t) => this.isReachedByNeither(chat, t));
  }

  private lineOf(chat: OpeningChat, name: string, rows: ReadonlyMap<string, OpeningBuilds | OpeningChanges>, mark: string, action: string = name): string {
    const both = [true, false].map(t => OpeningTable.rowOf(rows, OpeningTable.keyOf(t, chat, action)));
    const differences = both.flatMap(t => t instanceof OpeningBuilds ? [OpeningTable.differenceOf(t)] : []).join(", ");
    return `| ${chat.pairs * 2} messages | ${name} | ${both.map(t => String(t)).join(" | ")} | ${differences} | ${mark} |`;
  }

  private markOf(chat: OpeningChat, action: string): string {
    if (this.isReachedByNeither(chat, action))
      return "not compared";
    return this.markIn(this.times, chat, action);
  }

  private markIn(rows: ReadonlyMap<string, OpeningBuilds>, chat: OpeningChat, action: string): string {
    if (OpeningTable.isUndecidedIn(rows, chat, action))
      return "run again";
    return OpeningTable.isSlowerIn(rows, chat, action) ? "clearly slower" : "";
  }

  private static differenceOf(builds: OpeningBuilds): string {
    const difference = builds.difference;
    return Object.isNull(difference) ? "not known" : `${(difference / 1000).toFixed(2)} s`;
  }

  private isReachedByNeither(chat: OpeningChat, action: string): boolean {
    return [true, false].every(t => !OpeningTable.rowOf(this.times, OpeningTable.keyOf(t, chat, action)).isReached);
  }

  private isSlower(chat: OpeningChat, action: string): boolean {
    return OpeningTable.isSlowerIn(this.times, chat, action);
  }

  private isLastSlower(chat: OpeningChat, action: string): boolean {
    return OpeningTable.isSlowerIn(this.lasts, chat, action);
  }

  private isRestless(chat: OpeningChat, action: string): boolean {
    return OpeningTable.rowOf(this.changes, OpeningTable.keyOf(false, chat, action)).isMoreThan(OpeningTable.rowOf(this.changes, OpeningTable.keyOf(true, chat, action)));
  }

  private static isSlowerIn(rows: ReadonlyMap<string, OpeningBuilds>, chat: OpeningChat, action: string): boolean {
    return OpeningTable.rowOf(rows, OpeningTable.keyOf(false, chat, action)).isClearlySlowerThan(OpeningTable.rowOf(rows, OpeningTable.keyOf(true, chat, action)));
  }

  private static isUndecidedIn(rows: ReadonlyMap<string, OpeningBuilds>, chat: OpeningChat, action: string): boolean {
    return OpeningTable.rowOf(rows, OpeningTable.keyOf(false, chat, action)).isUndecidedAgainst(OpeningTable.rowOf(rows, OpeningTable.keyOf(true, chat, action)));
  }

  private static openingsOf(chat: OpeningChat): readonly string[] {
    return [OpeningTable.FIRST, OpeningTable.AGAIN, ...chat === OpeningChat.FOLDED ? [OpeningTable.KEPT] : []];
  }

  private static rowOf<T>(rows: ReadonlyMap<string, T>, key: string): T {
    const row = rows.get(key);
    if (Object.isUndefined(row))
      throw new ProfileException(`The table has no row for "${key}".`);
    return row;
  }

  private static namesOf(actionsOf: (chat: OpeningChat) => readonly string[], matches: (chat: OpeningChat, action: string) => boolean): readonly string[] {
    return OpeningChat.ALL.flatMap(chat => actionsOf(chat).filter(t => matches(chat, t)).map(t => OpeningTable.nameOf(chat, t)));
  }

  private static sentence(start: string, names: readonly string[]): readonly string[] {
    return names.length === 0 ? [] : [`${start}: ${names.join("; ")}.`];
  }

  private static lastOf(action: string): string {
    return `${action}, last change`;
  }

  private static nameOf(chat: OpeningChat, action: string): string {
    return `${chat.pairs * 2} messages, ${action}`;
  }

  private static keyOf(isReleased: boolean, chat: OpeningChat, action: string): string {
    return `${isReleased ? "the release" : "this version"}, ${chat.name}, ${action}`;
  }
}
