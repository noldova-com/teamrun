/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  type IToolHandler,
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
import "@noldova/context.core";
import { type CommandAsk, type ISenderCommands, type ISenderTokens, Resources as CoreResources } from "@noldova/teamrun.core";
import { type BackgroundTask, CommandStartParams } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { CommandTools } from "./command-tools.js";
import { DispatchedMethod } from "./dispatched-method.js";
import { MethodFailures } from "./method-failures.js";

export class CommandStartTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly senders: ISenderTokens;
  private readonly commands: ISenderCommands;

  public constructor(moduleId: string, senders: ISenderTokens, commands: ISenderCommands) {
    this.moduleId = moduleId;
    this.senders = senders;
    this.commands = commands;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.commandNoRunningTurn));
    const params = CommandStartParams.fromJson(CommandTools.runParamsOf(call.arguments, token));
    let task: BackgroundTask;
    try {
      task = await this.commands.startAskedCommandAsync(params, call.signal, ask => this.askAsync(call, ask));
    }
    catch (error) {
      if (error instanceof ToolFailureException)
        throw error;
      throw new ToolFailureException(MethodFailures.of(this.moduleId, DispatchedMethod.failureOf(error)));
    }

    return new ToolResult([ToolContent.fromText(JSON.stringify(task.toJson()), Resources.formatToolOrigin(CommandTools.run.name))]);
  }

  private async askAsync(call: ToolCall, ask: CommandAsk): Promise<void> {
    if (ask.needsAnswer)
      await this.requestAsync(call, ask);
    call.markSending();
  }

  private async requestAsync(call: ToolCall, ask: CommandAsk): Promise<void> {
    const outcome = await call.requestPermissionAsync({
      action: Resources.formatPermissionAction(this.moduleId, CommandTools.run.name),
      subject: ask.chatId,
      title: CoreResources.commandStartTitle,
      details: [
        { label: CoreResources.commandStartCommandLabel, kind: PermissionDetailKind.Code, value: ask.command },
        { label: CoreResources.sendFolderLabel, kind: PermissionDetailKind.Code, value: ask.folder },
        { label: CoreResources.commandStartDescriptionLabel, kind: PermissionDetailKind.AgentText, value: ask.description }
      ],
      risk: ToolRisk.High,
      options: [PermissionOption.AllowOnce, PermissionOption.Deny]
    });
    if (!outcome.isAllowed)
      throw new ToolFailureException(MethodFailures.ofDecision(outcome.decision));
  }
}
