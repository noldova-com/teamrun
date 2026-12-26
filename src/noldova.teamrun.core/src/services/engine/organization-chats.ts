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
import { type ChatPlace, type ChatPlaceParams, ChatResponder, type Chat, ChatCreateParams, ChatResponderParams, type Department,
  ErrorCode, Event, EventName, type Organization, OrganizationChat, OrganizationNodeKind, OrganizationParent, type OrganizationReportParams,
  Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { OrganizationChatOpening } from "../../models/organization-chat-opening.js";
import { PlacePeople } from "../../models/place-people.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { OrganizationService } from "../organization/organization.service.js";
import { UsedTeammates } from "../teammates/used-teammates.js";
import { UnflushedTransaction } from "../unflushed-transaction.js";
import type { EngineServices } from "./engine-services.js";

export class OrganizationChats {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly teammates: ITeammatesService;
  private readonly events: IEventSink;
  private readonly organization: OrganizationService;
  private readonly used: UsedTeammates;
  private readonly requireTeammateAsync: IEngineCallbacks["requireTeammateAsync"];

  public constructor(services: EngineServices, callbacks: IEngineCallbacks, organization: OrganizationService) {
    this.context = services.context;
    this.chats = services.chats;
    this.teammates = services.teammates;
    this.events = services.events;
    this.organization = organization;
    this.used = new UsedTeammates(services.context);
    this.requireTeammateAsync = callbacks.requireTeammateAsync;
  }

  public async createChatAsync(params: ChatCreateParams): Promise<Chat> {
    const place = params.place;
    return await UnflushedTransaction.runFollowedAsync(this.context.database.connection, async transaction => {
      const people = Object.isNull(place) ? null : await this.peopleOfAsync(place, transaction);
      const teammateId = params.teammateId ?? (Object.isNull(people) ? (await this.used.listAsync(transaction)).at(0) ?? null : null);
      const chat = await this.chats.createAsync(new ChatCreateParams(params.projectId, params.title, teammateId, place), transaction, null, people?.members);
      const answering = teammateId ?? people?.lead ?? null;
      return Object.isNull(answering) ? chat
        : await this.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(answering)), transaction);
    });
  }

  public async placeChatAsync(params: ChatPlaceParams): Promise<Chat> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (!Object.isNull(params.place))
        await this.peopleOfAsync(params.place, transaction);
      return await this.chats.setPlaceAsync(params.chatId, params.place, transaction);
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
        const chats = (await this.chats.listPlacedAsync(organization.id, transaction))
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
    const organization = await this.requireManagingAsync(caller, report, params.organizationId);
    const opening = await this.openAsync(new OrganizationChat(organization.id, report.id));
    return {
      [ProtocolResources.organizationIdField]: organization.id,
      [ProtocolResources.chatIdField]: opening.chat.id,
      [Resources.madeField]: opening.made
    };
  }

  public async requireReportAsync(callerId: string | null, reportId: string): Promise<Teammate> {
    const report = await this.requireTeammateAsync(reportId);
    if (Object.isNull(callerId))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatNotYourReport(report.name), [report.id]);
    await this.requireManagingAsync(await this.requireTeammateAsync(callerId), report, null);
    return report;
  }

  public async openOrganizationChatAsync(chat: OrganizationChat): Promise<Chat> {
    return (await this.openAsync(chat)).chat;
  }

  private async requireManagingAsync(caller: Teammate, report: Teammate, organizationId: string | null): Promise<Organization> {
    const organizations = (await this.organization.listAsync()).filter(t => Object.isNull(organizationId) || t.id === organizationId);
    const organization = organizations.find(t => t.managerOf(report.id) === caller.id);
    if (!Object.isUndefined(organization))
      return organization;
    const through = organizations.map(t => OrganizationChats.reportOnPath(t, caller.id, report.id)).find(t => !Object.isNull(t)) ?? null;
    const name = (await this.teammates.listAsync()).find(t => t.id === through)?.name ?? null;
    throw new ServiceException(ErrorCode.InvalidParams, Object.isNull(name) ? Resources.formatNotYourReport(report.name)
      : Resources.formatReportThrough(report.name, name), [report.id]);
  }

  private static unitOf(organization: Organization, unit: Department, teammates: readonly Teammate[], teammateId: string,
    departmentId: string | null): JsonObject {
    const leader = teammates.find(t => t.id === unit.leaderId);
    return {
      [ProtocolResources.departmentIdField]: unit.id,
      [ProtocolResources.nameField]: unit.name,
      [ProtocolResources.typeField]: organization.typeOfUnit(unit).name,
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
    let unit = OrganizationChats.departmentAt(organization, organization.parentOf(OrganizationParent.teammate(teammateId)));
    while (!Object.isUndefined(unit) && unit.leaderId === teammateId)
      unit = OrganizationChats.departmentAt(organization, organization.parentOf(OrganizationParent.department(unit.id)));
    return Object.isUndefined(unit) || !Object.isNull(unit.leaderId) ? null
      : { [ProtocolResources.departmentIdField]: unit.id, [ProtocolResources.nameField]: unit.name };
  }

  private static departmentAt(organization: Organization, node: OrganizationParent | null): Department | undefined {
    if (Object.isNull(node) || node.kind !== OrganizationNodeKind.Department)
      return undefined;
    const id = String(node.id);
    return organization.departments.find(t => t.id === id);
  }

  private static reportOnPath(organization: Organization, managerId: string, teammateId: string): string | null {
    for (let current: string | null = teammateId; !Object.isNull(current); current = organization.managerOf(current)) {
      if (organization.managerOf(current) === managerId)
        return current;
    }
    return null;
  }

  private async contactAsync(organization: Organization, teammate: Teammate, transaction: SqlTransaction): Promise<JsonObject> {
    const chat = await this.chats.findOrganizationChatAsync(new OrganizationChat(organization.id, teammate.id), transaction);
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

  public async openInAsync(chat: OrganizationChat, transaction: SqlTransaction): Promise<OrganizationChatOpening> {
    const teammate = await this.requireTeammateAsync(chat.teammateId, transaction);
    if (Object.isNull(await this.organization.findAsync(chat.organizationId, transaction)))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatOrganizationNotFound(chat.organizationId), [chat.organizationId]);
    const known = await this.chats.findOrganizationChatAsync(chat, transaction);
    if (!Object.isNull(known))
      return new OrganizationChatOpening(known, false);
    const made = await this.chats.createAsync(new ChatCreateParams(null, Resources.formatOrganizationChatTitle(teammate.name), teammate.id), transaction, chat);
    const answered = await this.chats.setResponderAsync(new ChatResponderParams(made.id, new ChatResponder(teammate.id)), transaction);
    return new OrganizationChatOpening(answered, true);
  }

  private async openAsync(chat: OrganizationChat): Promise<OrganizationChatOpening> {
    const opening = await this.context.database.connection.runInTransactionAsync(t => this.openInAsync(chat, t));
    if (opening.made)
      this.events.publish(new Event(EventName.StateInvalidated, null));
    return opening;
  }
}
