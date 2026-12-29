/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ErrorCode, Event, EventName, type Message, PersonFlag, type PersonFlagIdParams, type PersonFlagsPayload,
  Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { IPersonFlagsService } from "../../interfaces/i-person-flags.service.js";
import { Guid } from "../../models/guid.js";
import { Resources } from "../../resources.js";
import { ArchivedChats } from "../chats/archived-chats.js";
import type { DatabaseContext } from "../database-context.js";

export class PersonFlagsService implements IPersonFlagsService {
  private readonly context: DatabaseContext;
  private readonly archived: ArchivedChats;
  private readonly events: IEventSink;

  public constructor(context: DatabaseContext, events: IEventSink) {
    this.context = context;
    this.archived = new ArchivedChats(context);
    this.events = events;
  }

  public async listAsync(): Promise<readonly PersonFlag[]> {
    return await this.context.personFlags.listAsync();
  }

  public async addAsync(reply: Message, line: string, suggestedAnswer: string | null = null): Promise<PersonFlag> {
    const flag = new PersonFlag(Guid.createVersion7().toString(), reply.chatId, reply.teammateId, reply.id, reply.sequence, line,
      new Date().toISOString(), suggestedAnswer);
    const left = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const open = await this.context.personFlags.listOfAsync(reply.chatId, reply.teammateId, transaction);
      if (open.length >= ProtocolResources.maximumPersonFlags)
        throw new ServiceException(ErrorCode.Conflict, Resources.formatPersonFlagLimit(open), open.map(t => t.id));
      await this.context.personFlags.addAsync(flag, transaction);
      await this.archived.takeBackAsync(flag.chatId, transaction);
      return await this.context.personFlags.ofChatAsync(reply.chatId, transaction);
    });
    this.publish(left);
    return flag;
  }

  public async removeAsync(reply: Message, flagId: string): Promise<void> {
    const left = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const flag = (await this.context.personFlags.listOfAsync(reply.chatId, reply.teammateId, transaction)).find(t => t.id === flagId);
      if (Object.isUndefined(flag))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatPersonFlagNotFound(flagId), [flagId]);
      await this.context.personFlags.removeAsync(flagId, transaction);
      return await this.context.personFlags.ofChatAsync(flag.chatId, transaction);
    });
    this.publish(left);
  }

  public async endAsync(params: PersonFlagIdParams): Promise<void> {
    const left = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const flag = (await this.context.personFlags.listAsync(transaction)).find(t => t.id === params.flagId);
      if (Object.isUndefined(flag))
        return null;
      await this.context.personFlags.removeAsync(flag.id, transaction);
      return await this.context.personFlags.ofChatAsync(flag.chatId, transaction);
    });
    if (!Object.isNull(left))
      this.publish(left);
  }

  private publish(flags: PersonFlagsPayload): void {
    this.events.publish(new Event(EventName.PersonFlagsChanged, flags.toJson()));
  }
}
