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
import { type Message, type MessageSender, OrganizationChat, Resources as ProtocolResources, type TeammateMention } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { ChatWake } from "../../models/chat-wake.js";
import { Guid } from "../../models/guid.js";
import { JsonObjects } from "../../models/json-objects.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { UnreachedTeammate } from "../../models/unreached-teammate.js";
import type { UnstartedTeammate } from "../../models/unstarted-teammate.js";
import { Resources } from "../../resources.js";
import type { InstructionEditStore } from "../instructions/instruction-edit-store.js";
import { ChatWakes } from "./chat-wakes.js";
import type { EngineServices } from "./engine-services.js";

export class UnreachedLines {
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly edits: InstructionEditStore;
  private readonly wakes: ChatWakes;
  private readonly nameOf: (reply: Message) => string;

  public constructor(services: EngineServices, wakes: ChatWakes, nameOf: (reply: Message) => string) {
    this.chats = services.chats;
    this.messages = services.messages;
    this.edits = services.context.instructionEdits;
    this.wakes = wakes;
    this.nameOf = nameOf;
  }

  public static toldOf(asked: Message): readonly string[] {
    return UnreachedLines.noticesOf(asked).map(t => t[Resources.unreachedIdsField]).filter(t => Array.isArray(t)).flat().filter(t => Object.isString(t));
  }

  public async tellAsync(item: ReplyWork, reply: Message, addressed: readonly TeammateMention[], senders: readonly MessageSender[],
    unstarted: readonly UnstartedTeammate[], transaction: SqlTransaction): Promise<void> {
    if (UnreachedLines.noticesOf(item.trigger).length > 0)
      return;
    const unreached = await this.unreachedOfAsync(item, reply, addressed, senders, transaction);
    if (unreached.length === 0 && unstarted.length === 0)
      return;
    const names = Resources.formatNames([...unreached, ...unstarted].map(t => t.name));
    const view = {
      ...ChatWakes.taskViewOf(ProtocolResources.wakeUnreachedTask, names, unstarted.length === 0 ? null : ProtocolResources.wakeUnansweredEnd, null),
      [ProtocolResources.teammateNameField]: this.nameOf(reply),
      [Resources.unreachedIdsField]: unreached.map(t => t.teammateId)
    };
    const waiting = new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.Unreached, reply.chatId, reply.id, reply.chatId, [reply.id], ChatWakeState.Waiting,
      null, item.hop, new Date().toISOString(), view);
    const edits = await this.edits.readTextsAsync(transaction);
    const text = [...unreached.length === 0 ? [] : [Resources.formatUnreachedWake(unreached, edits)],
      ...unstarted.length === 0 ? [] : [Resources.formatUnstartedWake(unstarted, edits)]].join(Resources.transcriptSeparator);
    await this.wakes.addAsync(waiting, transaction);
    await this.wakes.updateAsync(waiting.settled(ChatWakeState.Ready, text, item.hop, item.turns + 1), transaction);
  }

  private static noticesOf(asked: Message): readonly JsonObject[] {
    return asked.details.map(t => t.payload).filter(JsonObjects.is).map(t => t[ProtocolResources.wakeTaskField]).filter(t => JsonObjects.is(t))
      .filter(t => t[ProtocolResources.kindField] === ProtocolResources.wakeUnreachedTask);
  }

  private async unreachedOfAsync(item: ReplyWork, reply: Message, addressed: readonly TeammateMention[], senders: readonly MessageSender[],
    transaction: SqlTransaction): Promise<readonly UnreachedTeammate[]> {
    const chatIds = new Map<string, string>();
    for (const { teammateId, chatId } of senders)
      if (!Object.isNull(teammateId) && chatId !== reply.chatId)
        chatIds.set(teammateId, chatId);
    const organizationChat = (await this.chats.findAsync(reply.chatId, transaction))?.organizationChat ?? null;
    const lines: UnreachedTeammate[] = [];
    for (const { teammateId, name } of addressed.filter(t => t.teammateId !== reply.teammateId && !item.sentTo.has(t.teammateId))) {
      const chatId = chatIds.get(teammateId);
      if (!Object.isUndefined(chatId))
        lines.push(new UnreachedTeammate(teammateId, name, chatId));
      else if (!Object.isNull(organizationChat)) {
        const own = await this.chats.findOrganizationChatAsync(new OrganizationChat(organizationChat.organizationId, teammateId), transaction);
        lines.push(new UnreachedTeammate(teammateId, name, own?.id ?? null));
      }
    }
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
