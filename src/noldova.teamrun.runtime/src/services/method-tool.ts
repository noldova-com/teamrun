/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  type IMethodHandler,
  type IToolHandler,
  PermissionOption,
  RequestContext,
  type ToolCall,
  ToolContent,
  ToolFailure,
  ToolFailureCode,
  ToolFailureException,
  ToolResult
} from "@noldova/desktop.runtime";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import "@noldova/context.core";
import { type IChatsService, type ISenderTokens, Resources as CoreResources } from "@noldova/teamrun.core";
import { ChatFolderAttachParams, MethodName, Organization, OrganizationParent, Resources as ProtocolResources, TeammatePlaceParams } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeGuard } from "../enums/change-guard.js";
import type { ChangeView } from "../models/change-view.js";
import { PermissionTitle } from "../models/permission-title.js";
import type { TeamRunChange } from "../models/teamrun-change.js";
import { Resources } from "../resources.js";
import type { ChangeSubjects } from "./change-subjects.js";
import { MethodFailures } from "./method-failures.js";
import { OrganizationPlaceTool } from "./organization-place-tool.js";
import { ToolScope } from "./tool-scope.js";

export class MethodTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly change: TeamRunChange;
  private readonly handler: IMethodHandler;
  private readonly subjects: ChangeSubjects;
  private readonly chats: IChatsService;
  private readonly placer: IMethodHandler | null;
  private readonly opener: IMethodHandler | null;
  private readonly senders: ISenderTokens | null;

  public constructor(moduleId: string, change: TeamRunChange, handler: IMethodHandler, subjects: ChangeSubjects, chats: IChatsService,
    placer: IMethodHandler | null = null, opener: IMethodHandler | null = null, senders: ISenderTokens | null = null) {
    this.moduleId = moduleId;
    this.change = change;
    this.handler = handler;
    this.subjects = subjects;
    this.chats = chats;
    this.placer = placer;
    this.opener = opener;
    this.senders = senders;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const { chatId, teammateId } = ToolScope.of(call);
    const input = this.change.payloadOf(call.arguments, await this.subjects.clearedOfAsync(this.change, call.arguments));
    const payload = this.change.guard === ChangeGuard.Place ? await this.subjects.placedAsync(input, teammateId)
      : this.change.guard === ChangeGuard.Organization ? await this.subjects.organizedAsync(this.change, input, teammateId)
      : this.change.guard === ChangeGuard.ChatFolder ? await this.chatNamedAsync(call, input) : input;
    const refusal = await this.refusalOfAsync(payload, chatId, teammateId);
    if (!Object.isNull(refusal))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, refusal));
    const placing = Object.isNull(this.placer) ? null : teammateId;
    const asked = this.change.asks && (this.change.asksInOwnChat || payload[Resources.chatIdField] !== chatId)
      ? await this.askAsync(call, payload, placing, chatId) : null;
    const counted = this.change.guard === ChangeGuard.ChatFiles ? 0 : asked?.files ?? null;
    const counts = Object.isNull(counted) ? payload : { ...payload, [Resources.expectedFilesField]: counted };
    const folder = await asked?.locateAsync?.() ?? asked?.folder ?? null;
    const placed = Object.isNull(folder) ? counts
      : { ...counts, [Object.hasOwn(counts, Resources.rootPathField) ? Resources.rootPathField : Resources.folderField]: folder };
    const token = this.senders?.senderTokenOf(call.session) ?? null;
    const sent = Object.isNull(token) ? placed : { ...placed, [ProtocolResources.senderTokenField]: token };
    call.markSending();
    const result = await this.sendAsync(call, sent);
    const origin = Resources.formatToolOrigin(this.change.descriptor.name);
    const unplaced = Object.isNull(this.placer) || Object.isNull(placing) ? null : await this.placeAsync(this.placer, call, result, placing);
    return new ToolResult([ToolContent.fromText(this.change.answerOf(result), origin),
      ...Object.isNull(unplaced) ? [] : [ToolContent.fromText(unplaced, origin)]]);
  }

  private async sendAsync(call: ToolCall, payload: Readonly<Record<string, JsonValue>>): Promise<JsonValue> {
    try {
      return await this.handler.handleAsync(new RequestContext(Resources.toolsClient, payload, call.signal, Resources.toolsConnection));
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.of(this.moduleId, error));
    }
  }

  private async chatNamedAsync(call: ToolCall, input: Readonly<Record<string, JsonValue>>): Promise<Record<string, JsonValue>> {
    const { [Resources.reportIdField]: reportId, [Resources.organizationIdField]: organizationId, ...rest } = input;
    const named = Object.hasOwn(rest, Resources.chatIdField);
    if (named === !Object.isUndefined(reportId) || (named && !Object.isUndefined(organizationId)))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.folderChatIncomplete));
    if (named)
      return rest;
    if (Object.isNull(this.opener))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.folderChatIncomplete));
    const payload = { [Resources.teammateIdField]: OrganizationPlaceTool.callerOf(call), [Resources.reportIdField]: String(reportId),
      [Resources.organizationIdField]: organizationId ?? null };
    try {
      const opened = JsonReader.fromValue(await this.opener.handleAsync(new RequestContext(Resources.toolsClient, payload, call.signal, Resources.toolsConnection)));
      return { [Resources.chatIdField]: opened.readNonBlankString(Resources.chatIdField), ...rest };
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }

  private async placeAsync(placer: IMethodHandler, call: ToolCall, result: JsonValue, teammateId: string): Promise<string | null> {
    const organizationId = Organization.fromJson(result).id;
    try {
      await placer.handleAsync(new RequestContext(Resources.toolsClient, new TeammatePlaceParams(organizationId, teammateId, OrganizationParent.person, 0).toJson(),
        call.signal, Resources.toolsConnection));
      return null;
    }
    catch (error) {
      return Resources.formatCreatorNotPlaced(organizationId, MethodFailures.of(this.moduleId, error).message);
    }
  }

  private async refusalOfAsync(payload: Readonly<Record<string, JsonValue>>, chatId: string, teammateId: string | null): Promise<string | null> {
    switch (this.change.guard) {
      case ChangeGuard.OwnProject: {
        const project = await this.projectOfAsync(chatId);
        return !Object.isNull(project) && payload[Resources.projectIdField] === project ? Resources.ownProjectRefused : null;
      }
      case ChangeGuard.OwnChat:
        if (payload[Resources.chatIdField] === chatId)
          return Resources.ownChatRefused;
        return await this.isInProjectOfAsync(payload[Resources.chatIdField], chatId) ? Resources.ownProjectChatRefused : null;
      case ChangeGuard.OwnMembership:
        return payload[Resources.chatIdField] === chatId && payload[Resources.teammateIdField] === teammateId
          ? Resources.ownMembershipRefused : null;
      case ChangeGuard.Caller:
        return payload[Resources.teammateIdField] === teammateId ? Resources.callerRefused : null;
      case ChangeGuard.ChatFiles: {
        const chat = await this.chats.findAsync(String(payload[Resources.chatIdField]));
        const count = !Object.isNull(chat) && Object.isNull(chat.projectId) ? await this.subjects.countFilesOfAsync(chat.id) : 0;
        return count > 0 ? Resources.chatFilesMoveRefused : null;
      }
      case ChangeGuard.OpenWork: {
        const work = payload[Resources.anywayField] === true ? null
          : await this.subjects.openWorkOfAsync(String(payload[Resources.chatIdField]));
        return Object.isNull(work) ? null : CoreResources.formatChatWorkGoesOn(work);
      }
      default:
        return null;
    }
  }

  private async requireAttachableAsync(payload: Readonly<Record<string, JsonValue>>): Promise<void> {
    try {
      await this.chats.requireAttachableAsync(ChatFolderAttachParams.fromJson(payload));
    }
    catch (error) {
      if (error instanceof ServiceException)
        throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatAttachRefused(error.message)));
      throw error;
    }
  }

  private async isInProjectOfAsync(subject: JsonValue | undefined, chatId: string): Promise<boolean> {
    const project = await this.projectOfAsync(chatId);
    return Object.isString(subject) && !Object.isNull(project) && (await this.chats.findAsync(subject))?.projectId === project;
  }

  private async projectOfAsync(chatId: string): Promise<string | null> {
    return (await this.chats.findAsync(chatId))?.projectId ?? null;
  }

  private async askAsync(call: ToolCall, payload: Readonly<Record<string, JsonValue>>, placing: string | null, chatId: string): Promise<ChangeView | null> {
    const found = await this.subjects.viewOfAsync(this.change, payload, chatId);
    if (Object.isNull(found) && this.change.guard === ChangeGuard.Organization)
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.organizationSubjectMissing));
    if (Object.isNull(found))
      return null;
    const view = Object.isNull(placing) ? found : await this.subjects.placingCreatorAsync(found, placing);
    if (this.change.method === MethodName.ChatFolderAttach)
      await this.requireAttachableAsync(payload);
    const outcome = await call.requestPermissionAsync({
      action: Resources.formatPermissionAction(this.moduleId, this.change.descriptor.name),
      subject: view.subject,
      title: PermissionTitle.clean(view.title),
      details: view.details,
      risk: Object.isNull(view.risk) ? this.change.descriptor.risk.default : view.risk,
      options: [PermissionOption.AllowOnce, PermissionOption.Deny]
    });
    if (!outcome.isAllowed)
      throw new ToolFailureException(MethodFailures.ofDecision(outcome.decision));
    if ((await this.subjects.viewOfAsync(this.change, payload, chatId))?.state !== view.state)
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Stale, Resources.changedBeforeAllowed));
    return view;
  }
}
