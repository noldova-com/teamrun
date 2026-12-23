/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KeptSenders } from "./kept-senders.js";
import type { ReplyWork } from "./reply-work.js";

export class KeptReply {
  public readonly replyId: string;
  public readonly hop: number;
  public readonly turns: number;
  public readonly chain: string;
  public readonly senders: KeptSenders;

  public constructor(replyId: string, hop: number, turns: number, chain: string, senders: KeptSenders) {
    this.replyId = replyId;
    this.hop = hop;
    this.turns = turns;
    this.chain = chain;
    this.senders = senders;
  }

  public static of(item: ReplyWork): KeptReply {
    return new KeptReply(item.message.id, item.hop, item.turns, item.chain, KeptSenders.of(item));
  }
}
