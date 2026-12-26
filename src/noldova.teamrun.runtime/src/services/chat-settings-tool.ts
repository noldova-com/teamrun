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
  PermissionDetailKind,
  PermissionOption,
  RequestContext,
  type ToolCall,
  ToolContent,
  ToolFailure,
  ToolFailureCode,
  ToolFailureException,
  ToolResult,
  ToolRisk
} from "@noldova/desktop.runtime";
import { JsonReader } from "@noldova/context.json";
import "@noldova/context.core";
import type { IChatsService, ISenderTokens, ITeammatesService } from "@noldova/teamrun.core";
import { ChatMemberSettings, ChatMemberSettingsParams, ChatMemberParams } from "@noldova/teamrun.protocol";

import { ChatSettingValue } from "../models/chat-setting-value.js";
import { PermissionTitle } from "../models/permission-title.js";
import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";
import { ToolScope } from "./tool-scope.js";

export class ChatSettingsTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly handler: IMethodHandler;
  private readonly senders: ISenderTokens;
  private readonly chats: IChatsService;
  private readonly teammates: ITeammatesService;

  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens, chats: IChatsService, teammates: ITeammatesService) {
    this.moduleId = moduleId;
    this.handler = handler;
    this.senders = senders;
    this.chats = chats;
    this.teammates = teammates;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const scope = ToolScope.of(call);
    const input = JsonReader.fromValue(call.arguments);
    const target = input.hasField(Resources.teammateIdArgument) ? ToolArguments.readNonBlank(input, Resources.teammateIdArgument) : scope.teammateId;
    const settings = ChatSettingsTool.settingsOf(input, input.hasField(Resources.clearArgument) && input.readBoolean(Resources.clearArgument));
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.settingsNoRunningTurn));
    if (Object.isNull(target))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.settingsDefaultTeammate));
    if (target !== scope.teammateId)
      await this.askAsync(call, scope.chatId, target, settings);
    call.markSending();
    try {
      const kept = await this.withProviderAsync(scope.chatId, target, settings);
      const result = await this.handler.handleAsync(new RequestContext(Resources.toolsClient,
        new ChatMemberSettingsParams(scope.chatId, target, kept, token).toJson(), call.signal, Resources.toolsConnection));
      return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(Resources.setChatSettingsTool))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }

  private static settingsOf(input: JsonReader, clear: boolean): ChatMemberSettings | null {
    const model = ChatSettingsTool.optionalOf(input, Resources.modelArgument);
    const effort = ChatSettingsTool.optionalOf(input, Resources.effortArgument);
    const speed = ChatSettingsTool.optionalOf(input, Resources.speedArgument);
    const named = !Object.isNull(model) || !Object.isNull(effort) || !Object.isNull(speed);
    if (clear && named)
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.settingsClearWithValues));
    if (!clear && !named)
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.settingsNothingToSet));
    return clear ? null : new ChatMemberSettings(model, effort, speed);
  }

  private async withProviderAsync(chatId: string, teammateId: string, settings: ChatMemberSettings | null): Promise<ChatMemberSettings | null> {
    const member = await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammateId));
    const providerId = member?.settings?.providerId ?? null;
    return Object.isNull(providerId) ? settings
      : new ChatMemberSettings(settings?.model ?? null, settings?.effort ?? null, settings?.speed ?? null, providerId);
  }

  private static optionalOf(input: JsonReader, name: string): string | null {
    return input.hasField(name) ? ToolArguments.readNonBlank(input, name) : null;
  }

  private static givenOf(settings: ChatMemberSettings | null): readonly ChatSettingValue[] {
    if (Object.isNull(settings))
      return [];
    const given: ChatSettingValue[] = [];
    if (!Object.isNull(settings.model))
      given.push(new ChatSettingValue(Resources.modelLabel, Resources.modelArgument, settings.model));
    if (!Object.isNull(settings.effort))
      given.push(new ChatSettingValue(Resources.effortLabel, Resources.effortArgument, settings.effort));
    if (!Object.isNull(settings.speed))
      given.push(new ChatSettingValue(Resources.speedLabel, Resources.speedArgument, settings.speed));
    return given;
  }

  private async askAsync(call: ToolCall, chatId: string, teammateId: string, settings: ChatMemberSettings | null): Promise<void> {
    const chat = await this.chats.findAsync(chatId);
    const teammate = await this.teammates.findAsync(teammateId);
    if (Object.isNull(chat) || Object.isNull(teammate)
      || Object.isNull(await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammateId))))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatResetTeammateNotInChat(teammateId)));
    const given = ChatSettingsTool.givenOf(settings);
    const outcome = await call.requestPermissionAsync({
      action: Resources.formatPermissionAction(this.moduleId, Resources.setChatSettingsTool),
      subject: `${chat.id}${Resources.nameSeparator}${teammate.id}`,
      title: PermissionTitle.clean(Object.isNull(settings) ? Resources.formatClearChatSettingsRequest(teammate.name, chat.title)
        : Resources.formatSetChatSettingsRequest(teammate.name, chat.title, given.map(t => `${t.argument} ${t.value}`))),
      details: [
        { label: Resources.teammateLabel, value: teammate.name, kind: PermissionDetailKind.Text },
        { label: Resources.chatLabel, value: chat.title, kind: PermissionDetailKind.Text },
        ...given.map(t => ({ label: t.label, value: t.value, kind: PermissionDetailKind.Text }))
      ],
      risk: ToolRisk.Medium,
      options: [PermissionOption.AllowOnce, PermissionOption.Deny]
    });
    if (!outcome.isAllowed)
      throw new ToolFailureException(MethodFailures.ofDecision(outcome.decision));
  }
}
