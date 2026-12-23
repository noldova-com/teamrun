/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  ObservedSettings,
  Provenance,
  RequestedSettings
} from "@noldova/teamrun.protocol";

export class LongReply {
  private static readonly TIME: string = "2026-12-22T00:00:00.000Z";
  private static readonly OUTPUT: string = Array.from({ length: 400 }, (_, i) => `line ${i} of the build output`).join("\n");

  public static of(id: string, sequence: number, output: string = `${id}\n${LongReply.OUTPUT}`): Message {
    return new Message(id, "c1", sequence, MessageAuthor.Provider, null, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Text, "Built it.", null, LongReply.TIME),
      new MessageDetail(1, DetailKind.Command, "npm run build", { output }, LongReply.TIME)
    ], new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
    LongReply.TIME, LongReply.TIME, LongReply.TIME);
  }

  public static jsonOf(id: string, output?: string): string {
    return JSON.stringify(LongReply.of(id, 1, output).toJson());
  }
}
