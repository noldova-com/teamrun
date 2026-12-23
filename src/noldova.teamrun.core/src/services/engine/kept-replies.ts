/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Event, EventName, type Message, MessageStatus } from "@noldova/teamrun.protocol";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { KeptReply } from "../../models/kept-reply.js";
import { KeptSenders } from "../../models/kept-senders.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { EngineServices } from "./engine-services.js";

export class KeptReplies {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly kept: Map<string, number> = new Map();

  public constructor(services: EngineServices) {
    this.context = services.context;
    this.messages = services.messages;
    this.events = services.events;
    this.log = services.log;
  }

  public async keepAsync(items: readonly ReplyWork[]): Promise<void> {
    const changed = items.filter(t => KeptReplies.canKeep(t)).map(t => KeptReply.of(t)).filter(t => this.kept.get(t.replyId) !== t.senders.handOffs.length);
    if (changed.length === 0)
      return;
    try {
      await this.context.database.connection.runInTransactionAsync(async transaction => {
        for (const reply of changed)
          await KeptReplies.insertAsync(reply, transaction);
      });
      for (const reply of changed)
        this.kept.set(reply.replyId, reply.senders.handOffs.length);
    }
    catch (error) {
      this.log?.write(Resources.formatRepliesNotKept(Resources.formatFailureKind(error)));
    }
  }

  public async keepAgainAsync(item: ReplyWork): Promise<void> {
    const reply = KeptReply.of(item);
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.messages.updateAsync(item.message, transaction);
      await KeptReplies.insertAsync(reply, transaction);
    });
    this.kept.set(reply.replyId, reply.senders.handOffs.length);
    this.events.publish(new Event(EventName.MessageUpdated, item.message.toJson()));
  }

  public async startAsync(replyId: string): Promise<void> {
    if (!this.kept.has(replyId))
      return;
    await this.context.database.connection.executeAsync(new SqlQuery(Resources.deleteKeptReply, [replyId]));
    this.kept.delete(replyId);
  }

  public async takeAsync(open: readonly Message[]): Promise<ReadonlyMap<Message, KeptReply>> {
    const waiting = new Map(open.filter(t => t.status === MessageStatus.Pending).map(t => [t.id, t]));
    const found = new Map<Message, KeptReply>();
    for (const row of await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectKeptReplies))) {
      const reply = new KeptReply(row.readString(Resources.replyIdColumn), row.readInteger(Resources.hopColumn), row.readInteger(Resources.turnsColumn),
        row.readString(Resources.chainColumn), KeptSenders.read(row.readString(Resources.sendersColumn)));
      this.kept.set(reply.replyId, reply.senders.handOffs.length);
      const message = waiting.get(reply.replyId);
      if (Object.isUndefined(message))
        await this.startAsync(reply.replyId);
      else
        found.set(message, reply);
    }
    return found;
  }

  public static canKeep(item: ReplyWork): boolean {
    return !item.isStarted && !item.isEnded && !item.continuesWork;
  }

  private static async insertAsync(reply: KeptReply, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.keepReply,
      [reply.replyId, reply.hop, reply.turns, reply.chain, JSON.stringify(reply.senders.toJson())]));
  }
}
