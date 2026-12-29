/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AnsweredFlag, EventName, PersonFlag, PersonFlagList, PersonFlagsPayload, MethodName } from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { SampleData } from "./sample-data.fixture";

export class SampleFlags {
  public static of(id: string, line: string, teammateId: string | null = "alice", chatId: string = "c1", sequence: number = 2,
    suggestedAnswer: string | null = null): PersonFlag {
    return new PersonFlag(id, chatId, teammateId, `m-${id}`, sequence, line, SampleData.timestamp, suggestedAnswer);
  }

  public static suggesting(id: string, line: string, suggestedAnswer: string, teammateId: string | null = "alice"): PersonFlag {
    return SampleFlags.of(id, line, teammateId, "c1", 2, suggestedAnswer);
  }

  public static at(createdAt: string, id: string, teammateId: string | null = "alice", chatId: string = "c1"): PersonFlag {
    return new PersonFlag(id, chatId, teammateId, `m-${id}`, 2, `Flag ${id}`, createdAt);
  }

  public static answered(...flags: readonly PersonFlag[]): readonly AnsweredFlag[] {
    return flags.map(t => new AnsweredFlag(t.id, t.line));
  }

  public static listIn(context: FakeWindowPartContext, ...flags: readonly PersonFlag[]): void {
    context.answer(MethodName.PersonFlagList, () => new PersonFlagList(flags).toJson()).answer(MethodName.PersonFlagDone, () => null);
  }

  public static emitIn(context: FakeWindowPartContext, chatId: string, ...flags: readonly PersonFlag[]): void {
    context.emit(EventName.PersonFlagsChanged, new PersonFlagsPayload(chatId, flags).toJson());
  }
}
