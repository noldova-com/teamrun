/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApprovalStatus, EventName, MethodName, TeammateLastReply } from "@noldova/teamrun.protocol";

import { Resources } from "../../src/resources";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { SampleFlags } from "./sample-flags.fixture";
import { TodayPart } from "./today-part.fixture";

export class TodayMove {
  private static readonly long: string = `node scripts/move-notes.ts ${"--keep-photos ".repeat(30)}--last`;
  private static readonly line: string = "The release notes need your look before Friday, and the hut map needs its new names.";

  public static readonly all: readonly TodayMove[] = [
    new TodayMove("the first request comes above a flag", t => TodayMove.flag(t), t => t.arriveAsync(t.ask("a1", "c1", "builder", "npm test", 0))),
    new TodayMove("the first account signs out above a flag", t => TodayMove.flag(t), t => TodayMove.signOutAsync(t, true)),
    new TodayMove("the first flag comes above the work", () => undefined, t => TodayMove.flagsAsync(t, 1)),
    new TodayMove("a request is answered elsewhere", t => {
      t.ask("a1", "c1", "builder", "npm test", 2);
      TodayMove.flag(t);
    }, t => TodayMove.answerAsync(t)),
    new TodayMove("an open request is answered elsewhere", t => void t.ask("a1", "c1", "builder", TodayMove.long, 2), t => TodayMove.answerAsync(t),
      t => t.pressAsync(t.button(t.row("Builder"), Resources.answerLineReview))),
    new TodayMove("an account signs in elsewhere", t => TodayMove.signOut(t, true), t => TodayMove.signOutAsync(t, false)),
    new TodayMove("a flag ends elsewhere", t => TodayMove.flag(t), t => TodayMove.flagsAsync(t, 0)),
    new TodayMove("the work can't be read", () => undefined, t => TodayMove.failAsync(t)),
    new TodayMove("the work can be read again", () => undefined, t => {
      t.context.answer(MethodName.WorkList, () => t.works.toJson());
      return t.changeWorksAsync(t.works);
    }, t => TodayMove.failAsync(t))
  ];

  public readonly name: string;
  public readonly start: (today: TodayPart) => void;
  public readonly changeAsync: (today: TodayPart) => Promise<void>;
  public readonly prepareAsync: (today: TodayPart) => Promise<void>;

  private constructor(name: string, start: (today: TodayPart) => void, changeAsync: (today: TodayPart) => Promise<void>,
    prepareAsync: (today: TodayPart) => Promise<void> = () => Promise.resolve()) {
    this.name = name;
    this.start = start;
    this.changeAsync = changeAsync;
    this.prepareAsync = prepareAsync;
  }

  private static flag(today: TodayPart): void {
    today.flag("f1", "c3", "writer", TodayMove.line, 65);
  }

  private static async flagsAsync(today: TodayPart, count: number): Promise<void> {
    SampleFlags.emitIn(today.context, "c3", ...count === 0 ? [] : [today.flag("f1", "c3", "writer", TodayMove.line, 0)]);
    await today.needsAsync(count);
  }

  private static signOut(today: TodayPart, isOut: boolean): void {
    today.lastReplies = isOut ? [new TeammateLastReply("translator", "c4", "m9", "Done.", TodayPart.ago(26), "a2")] : [];
  }

  private static async signOutAsync(today: TodayPart, isOut: boolean): Promise<void> {
    const flags = today.flags.length;
    TodayMove.signOut(today, isOut);
    today.context.emit(EventName.StateInvalidated, null);
    await today.needsAsync(flags + (isOut ? 1 : 0));
  }

  private static async answerAsync(today: TodayPart): Promise<void> {
    const decided = Required.of(today.approvals.get("a1")).withDecision("yes", SampleData.timestamp);
    today.approvals.set("a1", decided);
    today.context.emit(EventName.ApprovalUpdated, decided.toJson());
    await today.needsAsync(today.flags.length + [...today.approvals.values()].filter(t => t.status === ApprovalStatus.Pending).length);
  }

  private static failAsync(today: TodayPart): Promise<void> {
    today.context.fail(MethodName.WorkList, "The engine is busy.");
    return today.changeWorksAsync(today.works);
  }
}
