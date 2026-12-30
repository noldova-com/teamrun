/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChatWakeState } from "../../enums/chat-wake-state.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { ChatWake } from "../../models/chat-wake.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { ReplyOrder } from "./reply-order.js";

export class ChatWakes {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly log: ILog | null;
  private readonly skipped: Set<string> = new Set();
  private readonly changed: () => void;

  public constructor(context: DatabaseContext, messages: IMessagesService, log: ILog | null, changed: () => void) {
    this.context = context;
    this.messages = messages;
    this.log = log;
    this.changed = changed;
  }

  public static taskViewOf(kind: string, name: string, ending: string | null, text: string | null): JsonObject {
    return { [ProtocolResources.kindField]: kind, [ProtocolResources.nameField]: name, [ProtocolResources.endingField]: ending, [ProtocolResources.textField]: text };
  }

  public static startedByOf(sourceId: string, starterIds: readonly string[], ownerIds: readonly string[] = starterIds): JsonObject {
    const ids = new Set([sourceId, ...starterIds]);
    const owners = new Set(ownerIds);
    const ownsAll = owners.size === 0 || ids.symmetricDifference(owners).size === 0;
    return { ...ids.size > 1 ? { [Resources.startedByIdsField]: [...ids] } : {}, ...ownsAll ? {} : { [Resources.ownerIdsField]: [...owners] } };
  }

  public static ownerIdsOf(payload: JsonObject): readonly string[] {
    const ids = payload[Resources.ownerIdsField] ?? payload[Resources.startedByIdsField];
    return Array.isArray(ids) ? ids.filter(t => Object.isString(t)) : [];
  }

  public async addAsync(wake: ChatWake, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.insertChatWake,
      [wake.id, wake.chatId, wake.state, JSON.stringify(wake.toJson()), new Date().toISOString()]));
    this.changed();
  }

  public async updateAsync(changed: ChatWake, transaction: SqlTransaction): Promise<void> {
    const wake = changed.state === ChatWakeState.Ready && Object.isNull(changed.place)
      ? await this.placeLastAsync(changed, transaction) : changed;
    await transaction.executeAsync(new SqlQuery(Resources.updateChatWake,
      [wake.state, JSON.stringify(wake.toJson()), new Date().toISOString(), wake.id]));
    this.context.works.noteChanged(false);
    this.changed();
  }

  public async continueAsync(replyId: string, continuationId: string, transaction: SqlTransaction): Promise<void> {
    for (const wake of (await this.listAsync(ChatWakeState.Waiting, transaction)).filter(t => t.watchedIds.includes(replyId)))
      await this.updateAsync(wake.continuedBy(replyId, continuationId, true), transaction);
  }

  public async takeOverAsync(replyId: string, standInId: string, transaction: SqlTransaction, askedId: string | null = null): Promise<void> {
    for (const wake of (await this.listAsync(ChatWakeState.Waiting, transaction)).filter(t => t.watchedIds.includes(replyId)))
      await this.updateAsync(wake.takenOver(replyId, standInId, askedId), transaction);
  }

  public async listAsync(state: ChatWakeState, transaction?: SqlTransaction): Promise<readonly ChatWake[]> {
    const wakes = (await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(state === ChatWakeState.Ready
      ? Resources.selectReadyChatWakes : Resources.selectChatWakes, [state]))).flatMap(t => {
      try {
        return [ChatWake.fromJson(JsonReader.parse(t.readString(Resources.jsonColumn)).toJson())];
      }
      catch (error) {
        const id = t.readString(Resources.idColumn);
        if (!this.skipped.has(id))
          this.log?.write(Resources.formatChatWakeSkipped(id, Resources.formatFailureKind(error)));
        this.skipped.add(id);
        return [];
      }
    });
    return state === ChatWakeState.Ready ? ReplyOrder.sortWakes(wakes) : wakes;
  }

  private async placeLastAsync(wake: ChatWake, transaction: SqlTransaction): Promise<ChatWake> {
    const ready = (await this.listAsync(ChatWakeState.Ready, transaction)).filter(t => t.chatId === wake.chatId);
    return wake.withPlace(await this.messages.nextSequenceAsync(wake.chatId, transaction), Math.max(0, ...ready.map(t => ReplyOrder.rankOf(t))) + 1);
  }
}
