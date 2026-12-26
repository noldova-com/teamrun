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
import { type ISenderTokens, Resources as CoreResources } from "@noldova/teamrun.core";
import { WaitingMessagesTaken, WaitingMessagesTakeParams } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";

export class TakeWaitingMessagesTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly handler: IMethodHandler;
  private readonly senders: ISenderTokens;

  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens) {
    this.moduleId = moduleId;
    this.handler = handler;
    this.senders = senders;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.takeWaitingNoRunningTurn));
    try {
      const taken = WaitingMessagesTaken.fromJson(await this.handler.handleAsync(new RequestContext(Resources.toolsClient,
        new WaitingMessagesTakeParams(token).toJson(), call.signal, Resources.toolsConnection)));
      return new ToolResult([ToolContent.fromText(Resources.formatWaitingTaken(taken), Resources.formatToolOrigin(CoreResources.takeWaitingTool))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }
}
