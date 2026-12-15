/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { Message, MessageAuthor, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { LineClaim } from "../../src/app/models/line-claim";
import { SourceMember } from "../../src/app/models/source-member";
import { SourceRow } from "../../src/app/models/source-row";
import { WakeReceived } from "../../src/app/models/wake-received";
import { WakeReply } from "../../src/app/models/wake-reply";
import { SampleData } from "./sample-data.fixture";

export class ChainRows {
  public static from(id: string, sequence: number): SourceRow {
    const message = new Message(id, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null,
      SampleData.timestamp, [], null, null, [], new MessageSender("c2", "bob", "Bob"));
    const received = new WakeReceived("c2", [new WakeReply("Bob", MessageStatus.Completed, "Go.")], null, null);
    return new SourceRow(message, new SourceMember(message, received), false, null, 0, null);
  }

  public static reply(id: string, sequence: number, startId: string | null, isStartHeld: boolean = true, answers: Message | null = null): SourceRow {
    const message = new Message(id, "c1", sequence, MessageAuthor.Provider, startId, MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp);
    return new SourceRow(message, null, false, answers, 0, Object.isNull(startId) ? null : new LineClaim(startId, isStartHeld));
  }
}
