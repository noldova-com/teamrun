/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import { type Message, Resources as ProtocolResources, type TeammateMention } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { ChatWake } from "../../models/chat-wake.js";
import { Guid } from "../../models/guid.js";
import { JsonObjects } from "../../models/json-objects.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { UnreachedTeammate } from "../../models/unreached-teammate.js";
import type { UnstartedTeammate } from "../../models/unstarted-teammate.js";
import { Resources } from "../../resources.js";
import { ChatWakes } from "./chat-wakes.js";

export class UnreachedLines {
  private readonly messages: IMessagesService;
  private readonly wakes: ChatWakes;

  public constructor(messages: IMessagesService, wakes: ChatWakes) {
    this.messages = messages;
    this.wakes = wakes;
  }

  public static toldOf(asked: Message): readonly string[] {
    return UnreachedLines.noticesOf(asked).map(t => t[Resources.unreachedIdsField]).filter(t => Array.isArray(t)).flat().filter(t => Object.isString(t));
  }

  public async tellAsync(item: ReplyWork, reply: Message, addressed: readonly TeammateMention[], unstarted: readonly UnstartedTeammate[],
    transaction: SqlTransaction): Promise<void> {
    if (UnreachedLines.noticesOf(item.trigger).length > 0)
      return;
    const unreached = await this.unreachedOfAsync(item, reply, addressed, transaction);
    if (unreached.length === 0 && unstarted.length === 0)
      return;
    const names = Resources.formatNames([...unreached, ...unstarted].map(t => t.name));
    const text = [...unreached.length === 0 ? [] : [Resources.formatUnreachedWake(unreached)], ...unstarted.length === 0 ? [] : [Resources.formatUnstartedWake(unstarted)]]
      .join(Resources.transcriptSeparator);
    const view = {
      ...ChatWakes.taskViewOf(ProtocolResources.wakeUnreachedTask, names, null, null),
      [ProtocolResources.teammateNameField]: reply.teammateName,
      [Resources.unreachedIdsField]: unreached.map(t => t.teammateId)
    };
    const waiting = new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.Unreached, reply.chatId, reply.id, reply.chatId, [reply.id], ChatWakeState.Waiting,
      null, item.hop, new Date().toISOString(), view);
    await this.wakes.addAsync(waiting, transaction);
    await this.wakes.updateAsync(waiting.settled(ChatWakeState.Ready, text, item.hop, item.turns + 1), transaction);
  }

  private static noticesOf(asked: Message): readonly JsonObject[] {
    return asked.details.map(t => t.payload).filter(JsonObjects.is).map(t => t[ProtocolResources.wakeTaskField]).filter(t => JsonObjects.is(t))
      .filter(t => t[ProtocolResources.kindField] === ProtocolResources.wakeUnreachedTask);
  }

  private async unreachedOfAsync(item: ReplyWork, reply: Message, addressed: readonly TeammateMention[], transaction: SqlTransaction): Promise<readonly UnreachedTeammate[]> {
    const chatIds = new Map<string, string>();
    for (const { sender } of [item.trigger, ...item.takenIn])
      if (!Object.isNull(sender) && !Object.isNull(sender.teammateId) && sender.chatId !== reply.chatId)
        chatIds.set(sender.teammateId, sender.chatId);
    const lines = addressed.filter(t => t.teammateId !== reply.teammateId && !item.sentTo.has(t.teammateId))
      .flatMap(t => {
        const chatId = chatIds.get(t.teammateId);
        return Object.isUndefined(chatId) ? [] : [new UnreachedTeammate(t.teammateId, t.name, chatId)];
      });
    if (lines.length === 0)
      return [];
    const woken = await this.wokenByAsync(reply, transaction);
    return lines.filter(t => !woken.has(t.teammateId));
  }

  private async wokenByAsync(reply: Message, transaction: SqlTransaction): Promise<ReadonlySet<string | null | undefined>> {
    const woken = new Set<string | null | undefined>();
    for (const wake of await this.wakes.listAsync(ChatWakeState.Waiting, transaction))
      if (wake.kind === ChatWakeKind.Reply && !wake.isQuiet && wake.isContinuedFrom(reply.id))
        woken.add((await this.messages.findAsync(wake.sourceMessageId, transaction))?.teammateId);
    return woken;
  }
}
