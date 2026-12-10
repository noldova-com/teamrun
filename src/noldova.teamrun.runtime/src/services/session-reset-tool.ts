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
import type { IConversationsService, ISenderTokens, ITeammatesService } from "@noldova/teamrun.core";
import { ChatSessionResetParams, ConversationMemberParams } from "@noldova/teamrun.protocol";

import { PermissionTitle } from "../models/permission-title.js";
import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";
import { ToolScope } from "./tool-scope.js";

export class SessionResetTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly handler: IMethodHandler;
  private readonly senders: ISenderTokens;
  private readonly conversations: IConversationsService;
  private readonly teammates: ITeammatesService;

  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens, conversations: IConversationsService, teammates: ITeammatesService) {
    this.moduleId = moduleId;
    this.handler = handler;
    this.senders = senders;
    this.conversations = conversations;
    this.teammates = teammates;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const scope = ToolScope.of(call);
    const input = JsonReader.fromValue(call.arguments);
    const target = input.hasField(Resources.teammateIdArgument) ? ToolArguments.readNonBlank(input, Resources.teammateIdArgument) : scope.teammateId;
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.resetNoRunningTurn));
    if (Object.isNull(target))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.resetDefaultTeammate));
    if (target !== scope.teammateId)
      await this.askAsync(call, scope.chatId, target);
    call.markSending();
    try {
      const result = await this.handler.handleAsync(new RequestContext(Resources.toolsClient, new ChatSessionResetParams(scope.chatId, target, token).toJson(),
        call.signal, Resources.toolsConnection));
      return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(Resources.resetSessionTool))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }

  private async askAsync(call: ToolCall, chatId: string, teammateId: string): Promise<void> {
    const chat = await this.conversations.findAsync(chatId);
    const teammate = await this.teammates.findAsync(teammateId);
    if (Object.isNull(chat) || Object.isNull(teammate)
      || Object.isNull(await this.conversations.findMemberAsync(new ConversationMemberParams(chatId, teammateId))))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatResetTeammateNotInChat(teammateId)));
    const outcome = await call.requestPermissionAsync({
      action: Resources.formatPermissionAction(this.moduleId, Resources.resetSessionTool),
      subject: `${chat.id}${Resources.nameSeparator}${teammate.id}`,
      title: PermissionTitle.clean(Resources.formatResetSessionRequest(teammate.name, chat.title)),
      details: [
        { label: Resources.teammateLabel, value: teammate.name, kind: PermissionDetailKind.Text },
        { label: Resources.chatLabel, value: chat.title, kind: PermissionDetailKind.Text }
      ],
      risk: ToolRisk.Medium,
      options: [PermissionOption.AllowOnce, PermissionOption.Deny]
    });
    if (!outcome.isAllowed)
      throw new ToolFailureException(MethodFailures.ofDecision(outcome.decision));
  }
}
