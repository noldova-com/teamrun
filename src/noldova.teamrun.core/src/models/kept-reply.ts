/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { KeptSenders } from "./kept-senders.js";
import type { ReplyWork } from "./reply-work.js";

export class KeptReply {
  public readonly replyId: string;
  public readonly hop: number;
  public readonly turns: number;
  public readonly chain: string;
  public readonly senders: KeptSenders;
  public readonly isChosenHere: boolean | null;

  public constructor(replyId: string, hop: number, turns: number, chain: string, senders: KeptSenders, isChosenHere: boolean | null) {
    this.replyId = replyId;
    this.hop = hop;
    this.turns = turns;
    this.chain = chain;
    this.senders = senders;
    this.isChosenHere = isChosenHere;
  }

  public static of(item: ReplyWork): KeptReply {
    return new KeptReply(item.message.id, item.hop, item.turns, item.chain, KeptSenders.of(item), item.isChosenHere);
  }

  public static read(replyId: string, hop: number, turns: number, chain: string, stored: string): KeptReply {
    return new KeptReply(replyId, hop, turns, chain, KeptSenders.read(stored), KeptReply.readChosenHere(stored));
  }

  public format(): string {
    return JSON.stringify({ ...this.senders.toJson(), [Resources.isChosenHereField]: this.isChosenHere });
  }

  private static readChosenHere(stored: string): boolean | null {
    try {
      const reader = JsonReader.parse(stored);
      return reader.hasField(Resources.isChosenHereField) ? reader.readBoolean(Resources.isChosenHereField) : null;
    }
    catch {
      return null;
    }
  }
}
