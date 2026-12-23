/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FailureCode } from "@noldova/desktop.protocol";
import {
  type IToolHandler,
  MethodFailureException,
  PermissionDetailKind,
  PermissionOption,
  type ToolCall,
  ToolContent,
  ToolFailure,
  ToolFailureCode,
  ToolFailureException,
  ToolResult,
  ToolRisk
} from "@noldova/desktop.runtime";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import "@noldova/context.core";
import { type ISenderSends, type ISenderTokens, type ITeammatesService, Resources as CoreResources, type SendAsk } from "@noldova/teamrun.core";
import { MentionResolver, MessageSendParams, type MessageSendResult, TeammateMention } from "@noldova/teamrun.protocol";

import { PermissionTitle } from "../models/permission-title.js";
import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { DispatchedMethod } from "./dispatched-method.js";
import { MethodFailures } from "./method-failures.js";

export class SendTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly senders: ISenderTokens;
  private readonly sends: ISenderSends;
  private readonly teammates: ITeammatesService;

  public constructor(moduleId: string, senders: ISenderTokens, sends: ISenderSends, teammates: ITeammatesService) {
    this.moduleId = moduleId;
    this.senders = senders;
    this.sends = sends;
    this.teammates = teammates;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const input = JsonReader.fromValue(call.arguments);
    const result = await this.sendToAsync(call, ToolArguments.readNonBlank(input, Resources.chatIdArgument),
      ToolArguments.readNonBlank(input, Resources.textArgument), Resources.sendMessageTool, call.arguments[Resources.wakeWhenDoneArgument] === true,
      call.arguments[Resources.urgentArgument] === true);

    return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(Resources.sendMessageTool))]);
  }

  public async sendToAsync(call: ToolCall, chatId: string, text: string, tool: string, isWaking: boolean, isUrgent: boolean): Promise<JsonObject> {
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.noRunningTurn));
    const mentioned = MentionResolver.resolveTeammateText(text, (await this.teammates.listAsync()).map(t => new TeammateMention(t.id, t.name))).map(t => t.teammateId);
    const params = new MessageSendParams(chatId, text, null, null, [], mentioned, null, token, isWaking, [], isUrgent);
    const sendId = this.sends.announceSend(params);
    try {
      return await this.sendAsync(call, params, tool);
    }
    catch (error) {
      if (!Object.isNull(sendId))
        this.sends.abandonSend(sendId);
      throw error;
    }
  }

  private async sendAsync(call: ToolCall, params: MessageSendParams, tool: string): Promise<JsonObject> {
    for (let round = 1; ; round++) {
      const ask = await this.sends.describeSendAsync(params);
      if (Object.isNull(ask) || await this.askAsync(call, ask, params, tool)) {
        call.markSending();
        try {
          return SendTool.answerOf(await this.sends.sendAllowedAsync(params, ask?.binding ?? null));
        }
        catch (error) {
          const failure = DispatchedMethod.failureOf(error);
          if (!SendTool.isChanged(failure))
            throw new ToolFailureException(MethodFailures.of(this.moduleId, failure));
          call.markNothingSent();
        }
      }
      if (round >= CoreResources.sendAskRounds)
        throw new ToolFailureException(new ToolFailure(ToolFailureCode.Stale, Resources.changedBeforeAllowed));
    }
  }

  private static answerOf(result: MessageSendResult): JsonObject {
    return Object.isNull(result.urgentDelivery) ? result.toJson()
      : { [Resources.urgentNoteField]: Resources.urgentNotes[result.urgentDelivery], ...result.toJson() };
  }

  private static isChanged(failure: MethodFailureException): boolean {
    return failure.failure.code === FailureCode.Conflict && failure.failure.message === CoreResources.sendChangedBeforeAllowed;
  }

  private async askAsync(call: ToolCall, ask: SendAsk, params: MessageSendParams, tool: string): Promise<boolean> {
    const outcome = await call.requestPermissionAsync({
      action: Resources.formatPermissionAction(this.moduleId, tool),
      subject: ask.chatId,
      title: PermissionTitle.clean(ask.title),
      details: [
        { label: CoreResources.sendChatLabel, kind: PermissionDetailKind.Text, value: ask.chatTitle },
        { label: CoreResources.sendStartsLabel, kind: PermissionDetailKind.Text, value: ask.starts },
        ...String.isNullOrEmpty(ask.responders) ? [] : [{ label: CoreResources.sendRespondersLabel, kind: PermissionDetailKind.Text, value: ask.responders }],
        { label: CoreResources.sendFolderLabel, kind: PermissionDetailKind.Code, value: ask.folder },
        { label: CoreResources.sendMessageLabel, kind: PermissionDetailKind.AgentText, value: params.text }
      ],
      risk: ToolRisk.Medium,
      options: [PermissionOption.AllowOnce, PermissionOption.Deny]
    });
    if (!outcome.isAllowed)
      throw new ToolFailureException(MethodFailures.ofDecision(outcome.decision));
    return (await this.sends.describeSendAsync(params))?.binding === ask.binding;
  }
}
