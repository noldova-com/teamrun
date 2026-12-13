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
  RequestContext,
  type ToolCall,
  ToolContent,
  ToolFailure,
  ToolFailureCode,
  ToolFailureException,
  ToolResult
} from "@noldova/desktop.runtime";
import { JsonReader } from "@noldova/context.json";
import "@noldova/context.core";
import type { ISenderTokens } from "@noldova/teamrun.core";
import { ReportCommandMoveParams } from "@noldova/teamrun.protocol";

import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";

export class CommandMoveTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly handler: IMethodHandler;
  private readonly senders: ISenderTokens;

  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens) {
    this.moduleId = moduleId;
    this.handler = handler;
    this.senders = senders;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const input = JsonReader.fromValue(call.arguments);
    const reportId = ToolArguments.readNonBlank(input, Resources.teammateIdArgument);
    const chatId = ToolArguments.readNonBlank(input, Resources.chatIdArgument);
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.moveCommandNoRunningTurn));
    call.markSending();
    try {
      const result = await this.handler.handleAsync(new RequestContext(Resources.toolsClient, new ReportCommandMoveParams(token, reportId, chatId).toJson(),
        call.signal, Resources.toolsConnection));
      return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(Resources.moveCommandTool))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }
}
