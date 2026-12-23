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
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { type ISenderTokens, Resources as CoreResources } from "@noldova/teamrun.core";
import { PersonAnswerParams } from "@noldova/teamrun.protocol";

import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";

export class AnswerPersonTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly handler: IMethodHandler;
  private readonly senders: ISenderTokens;

  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens) {
    this.moduleId = moduleId;
    this.handler = handler;
    this.senders = senders;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const text = ToolArguments.readNonBlank(JsonReader.fromValue(call.arguments), Resources.textArgument);
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.answerPersonNoRunningTurn));
    try {
      await this.handler.handleAsync(new RequestContext(Resources.toolsClient, new PersonAnswerParams(token, text).toJson(), call.signal,
        Resources.toolsConnection));
      return new ToolResult([ToolContent.fromText(Resources.answerPersonShown, Resources.formatToolOrigin(CoreResources.answerPersonTool))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }
}
