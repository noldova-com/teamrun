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
import type { ReplyWork } from "../../models/reply-work.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { EngineServices } from "./engine-services.js";

export class KeptReplies {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly kept: Set<string> = new Set();

  public constructor(services: EngineServices) {
    this.context = services.context;
    this.messages = services.messages;
    this.events = services.events;
    this.log = services.log;
  }

  public async keepAsync(items: readonly ReplyWork[]): Promise<void> {
    const added = items.filter(t => KeptReplies.canKeep(t) && !this.kept.has(t.message.id));
    if (added.length === 0)
      return;
    try {
      await this.context.database.connection.runInTransactionAsync(async transaction => {
        for (const item of added)
          await KeptReplies.insertAsync(item, transaction);
      });
      for (const item of added)
        this.kept.add(item.message.id);
    }
    catch (error) {
      this.log?.write(Resources.formatRepliesNotKept(Resources.formatFailureKind(error)));
    }
  }

  public async keepAgainAsync(item: ReplyWork): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.messages.updateAsync(item.message, transaction);
      await KeptReplies.insertAsync(item, transaction);
    });
    this.kept.add(item.message.id);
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
      const reply = new KeptReply(row.readString(Resources.replyIdColumn), row.readInteger(Resources.hopColumn), row.readInteger(Resources.turnsColumn));
      this.kept.add(reply.replyId);
      const message = waiting.get(reply.replyId);
      if (Object.isUndefined(message))
        await this.startAsync(reply.replyId);
      else
        found.set(message, reply);
    }
    return found;
  }

  public static canKeep(item: ReplyWork): boolean {
    return !item.isStarted && !item.isEnded && Object.isNull(item.wake) && Object.isNull(item.continued);
  }

  private static async insertAsync(item: ReplyWork, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.keepReply, [item.message.id, item.hop, item.turns]));
  }
}
