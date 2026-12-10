/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { type ChatPlace, type ChatPlaceParams, ChatResponder, type Conversation, ConversationCreateParams, ConversationResponderParams, type Department,
  ErrorCode, Event, EventName, type Organization, OrganizationChat, OrganizationNodeKind, OrganizationParent, type OrganizationReportParams,
  Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";

import type { IConversationsService } from "../../interfaces/i-conversations.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { OrganizationChatOpening } from "../../models/organization-chat-opening.js";
import { PlacePeople } from "../../models/place-people.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { OrganizationService } from "../organization/organization.service.js";
import type { EngineServices } from "./engine-services.js";

export class OrganizationChats {
  private readonly context: DatabaseContext;
  private readonly conversations: IConversationsService;
  private readonly teammates: ITeammatesService;
  private readonly events: IEventSink;
  private readonly organization: OrganizationService;
  private readonly requireTeammateAsync: IEngineCallbacks["requireTeammateAsync"];

  public constructor(services: EngineServices, callbacks: IEngineCallbacks, organization: OrganizationService) {
    this.context = services.context;
    this.conversations = services.conversations;
    this.teammates = services.teammates;
    this.events = services.events;
    this.organization = organization;
    this.requireTeammateAsync = callbacks.requireTeammateAsync;
  }

  public async createChatAsync(params: ConversationCreateParams): Promise<Conversation> {
    const place = params.place;
    if (Object.isNull(place))
      return await this.conversations.createAsync(params);
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const people = await this.peopleOfAsync(place, transaction);
      const conversation = await this.conversations.createAsync(params, transaction, null, people.members);
      return Object.isNull(people.lead) ? conversation
        : await this.conversations.setResponderAsync(new ConversationResponderParams(conversation.id, new ChatResponder(people.lead)), transaction);
    });
  }

  public async placeChatAsync(params: ChatPlaceParams): Promise<Conversation> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (!Object.isNull(params.place))
        await this.peopleOfAsync(params.place, transaction);
      return await this.conversations.setPlaceAsync(params.chatId, params.place, transaction);
    });
  }

  public async readOrganizationPlaceAsync(teammateId: string): Promise<readonly JsonObject[]> {
    await this.requireTeammateAsync(teammateId);
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const teammates = await this.teammates.listAsync(transaction);
      const node = OrganizationParent.teammate(teammateId);
      const places: JsonObject[] = [];
      for (const organization of await this.organization.listAsync(transaction)) {
        if (Object.isNull(organization.parentOf(node)))
          continue;
        const managerId = organization.managerOf(teammateId);
        const manager = teammates.find(t => t.id === managerId);
        const departmentId = organization.departmentOf(teammateId);
        const units = organization.departments
          .filter(t => t.leaderId === teammateId || t.id === departmentId || OrganizationChats.unitManagerOf(organization, t) === teammateId)
          .map(t => OrganizationChats.unitOf(organization, t, teammates, teammateId, departmentId));
        const reports: JsonObject[] = [];
        for (const report of teammates.filter(t => t.id !== teammateId && organization.managerOf(t.id) === teammateId))
          reports.push({ ...await this.contactAsync(organization, report, transaction),
            [Resources.throughField]: OrganizationChats.throughOf(organization, report.id) });
        const chats = (await this.conversations.listPlacedAsync(organization.id, transaction))
          .filter(t => !Object.isNull(t.place) && t.place.parent.equals(node))
          .map(t => ({ [ProtocolResources.chatIdField]: t.id, [ProtocolResources.titleField]: t.title }));
        places.push({
          [ProtocolResources.organizationIdField]: organization.id,
          [ProtocolResources.nameField]: organization.name,
          [Resources.managerField]: Object.isUndefined(manager) ? null : await this.contactAsync(organization, manager, transaction),
          [Resources.unitsField]: units,
          [Resources.reportsField]: reports,
          [Resources.chatsField]: chats
        });
      }
      return places;
    });
  }

  public async openReportChatAsync(params: OrganizationReportParams): Promise<JsonObject> {
    const caller = await this.requireTeammateAsync(params.teammateId);
    const report = await this.requireTeammateAsync(params.reportId);
    const organizations = (await this.organization.listAsync()).filter(t => Object.isNull(params.organizationId) || t.id === params.organizationId);
    const organization = organizations.find(t => t.managerOf(report.id) === caller.id);
    if (Object.isUndefined(organization)) {
      const through = organizations.map(t => OrganizationChats.reportOnPath(t, caller.id, report.id)).find(t => !Object.isNull(t)) ?? null;
      const name = (await this.teammates.listAsync()).find(t => t.id === through)?.name ?? null;
      throw new ServiceException(ErrorCode.InvalidParams, Object.isNull(name) ? Resources.formatNotYourReport(report.name)
        : Resources.formatReportThrough(report.name, name), [report.id]);
    }
    const opening = await this.openAsync(new OrganizationChat(organization.id, report.id));
    return {
      [ProtocolResources.organizationIdField]: organization.id,
      [ProtocolResources.chatIdField]: opening.conversation.id,
      [Resources.madeField]: opening.made
    };
  }

  public async openOrganizationChatAsync(chat: OrganizationChat): Promise<Conversation> {
    return (await this.openAsync(chat)).conversation;
  }

  private static unitOf(organization: Organization, unit: Department, teammates: readonly Teammate[], teammateId: string,
    departmentId: string | null): JsonObject {
    const leader = teammates.find(t => t.id === unit.leaderId);
    const type = organization.typeOf(unit.id);
    return {
      [ProtocolResources.departmentIdField]: unit.id,
      [ProtocolResources.nameField]: unit.name,
      [ProtocolResources.typeField]: Object.isNull(type) ? null : type.name,
      [Resources.leaderField]: Object.isUndefined(leader) ? null
        : { [ProtocolResources.teammateIdField]: leader.id, [ProtocolResources.nameField]: leader.name },
      [Resources.leadsField]: unit.leaderId === teammateId,
      [Resources.underField]: unit.leaderId !== teammateId && unit.id !== departmentId
    };
  }

  private static unitManagerOf(organization: Organization, unit: Department): string | null {
    for (let current: OrganizationParent | null = unit.parent; !Object.isNull(current); current = organization.parentOf(current)) {
      if (current.kind === OrganizationNodeKind.Teammate)
        return String(current.id);
      const above = OrganizationChats.departmentAt(organization, current);
      if (!Object.isUndefined(above) && !Object.isNull(above.leaderId))
        return above.leaderId;
    }
    return null;
  }

  private static throughOf(organization: Organization, teammateId: string): JsonObject | null {
    for (let current = organization.parentOf(OrganizationParent.teammate(teammateId)); !Object.isNull(current); current = organization.parentOf(current)) {
      const unit = OrganizationChats.departmentAt(organization, current);
      if (Object.isUndefined(unit))
        return null;
      if (Object.isNull(unit.leaderId))
        return { [ProtocolResources.departmentIdField]: unit.id, [ProtocolResources.nameField]: unit.name };
      if (unit.leaderId !== teammateId)
        return null;
    }
    return null;
  }

  private static departmentAt(organization: Organization, node: OrganizationParent): Department | undefined {
    const id = String(node.id);
    return node.kind === OrganizationNodeKind.Department ? organization.departments.find(t => t.id === id) : undefined;
  }

  private static reportOnPath(organization: Organization, managerId: string, teammateId: string): string | null {
    for (let current: string | null = teammateId; !Object.isNull(current); current = organization.managerOf(current)) {
      if (organization.managerOf(current) === managerId)
        return current;
    }
    return null;
  }

  private async contactAsync(organization: Organization, teammate: Teammate, transaction: SqlTransaction): Promise<JsonObject> {
    const chat = await this.conversations.findOrganizationChatAsync(new OrganizationChat(organization.id, teammate.id), transaction);
    return {
      [ProtocolResources.teammateIdField]: teammate.id,
      [ProtocolResources.nameField]: teammate.name,
      [ProtocolResources.chatIdField]: Object.isNull(chat) ? null : chat.id
    };
  }

  private async peopleOfAsync(place: ChatPlace, transaction: SqlTransaction): Promise<PlacePeople> {
    const organization = await this.organization.findAsync(place.organizationId, transaction);
    if (Object.isNull(organization))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatOrganizationNotFound(place.organizationId), [place.organizationId]);
    const id = String(place.parent.id);
    if (place.parent.kind === OrganizationNodeKind.Teammate) {
      if (Object.isNull(organization.parentOf(place.parent)))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatTeammateNotPlaced(id), [id]);
      return new PlacePeople([id], id);
    }
    const department = organization.departments.find(t => t.id === id);
    if (Object.isUndefined(department))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatDepartmentNotFound(id), [id]);
    const members = organization.members.filter(t => t.departmentId === id).map(t => t.teammateId);
    return new PlacePeople(Object.isNull(department.leaderId) ? members : [department.leaderId, ...members], department.leaderId);
  }

  private async openAsync(chat: OrganizationChat): Promise<OrganizationChatOpening> {
    const teammate = await this.requireTeammateAsync(chat.teammateId);
    const opening = await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (Object.isNull(await this.organization.findAsync(chat.organizationId, transaction)))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatOrganizationNotFound(chat.organizationId), [chat.organizationId]);
      const known = await this.conversations.findOrganizationChatAsync(chat, transaction);
      if (!Object.isNull(known))
        return new OrganizationChatOpening(known, false);
      const made = await this.conversations.createAsync(new ConversationCreateParams(null, Resources.formatOrganizationChatTitle(teammate.name), teammate.id),
        transaction, chat);
      const answered = await this.conversations.setResponderAsync(new ConversationResponderParams(made.id, new ChatResponder(teammate.id)), transaction);
      return new OrganizationChatOpening(answered, true);
    });
    if (opening.made)
      this.events.publish(new Event(EventName.StateInvalidated, null));
    return opening;
  }
}
