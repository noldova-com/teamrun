/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  type IMethodHandler,
  type IToolDescriptor,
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
import type { ISenderTokens } from "@noldova/teamrun.core";
import { OwnReminderCancelParams, OwnReminderListParams } from "@noldova/teamrun.protocol";

import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";

export class OwnRemindersTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly descriptor: IToolDescriptor;
  private readonly handler: IMethodHandler;
  private readonly senders: ISenderTokens;
  private readonly cancels: boolean;

  public constructor(moduleId: string, descriptor: IToolDescriptor, handler: IMethodHandler, senders: ISenderTokens, cancels: boolean) {
    this.moduleId = moduleId;
    this.descriptor = descriptor;
    this.handler = handler;
    this.senders = senders;
    this.cancels = cancels;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.remindersNoRunningTurn));
    const params = this.cancels
      ? new OwnReminderCancelParams(token, ToolArguments.readNonBlank(JsonReader.fromValue(call.arguments), Resources.reminderIdArgument))
      : new OwnReminderListParams(token);
    if (this.cancels)
      call.markSending();
    try {
      const result = await this.handler.handleAsync(new RequestContext(Resources.toolsClient, params.toJson(), call.signal, Resources.toolsConnection));
      return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(this.descriptor.name))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }
}
