/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { Message, MessageAuthor, type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class LineReplies {
  public static of(name: string, status: MessageStatus, details: readonly MessageDetail[] = []): Message {
    const isOpen = status === MessageStatus.Pending || status === MessageStatus.Running;
    return new Message(name.toLowerCase(), "c1", 1, MessageAuthor.Provider, "m0", status, details, SampleData.provenance, SampleData.timestamp,
      status === MessageStatus.Pending ? null : SampleData.timestamp, isOpen ? null : SampleData.timestamp, [], name.toLowerCase(), name);
  }
}
