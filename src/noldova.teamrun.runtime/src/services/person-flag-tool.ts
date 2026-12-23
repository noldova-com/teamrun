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
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";

export class PersonFlagTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly descriptor: IToolDescriptor;
  private readonly handler: IMethodHandler;
  private readonly senders: ISenderTokens;
  private readonly argument: string;
  private readonly field: string;
  private readonly optionals: ReadonlyMap<string, string>;

  public constructor(moduleId: string, descriptor: IToolDescriptor, handler: IMethodHandler, senders: ISenderTokens, argument: string, field: string,
    optionals: ReadonlyMap<string, string> = new Map()) {
    this.moduleId = moduleId;
    this.descriptor = descriptor;
    this.handler = handler;
    this.senders = senders;
    this.argument = argument;
    this.field = field;
    this.optionals = optionals;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const input = JsonReader.fromValue(call.arguments);
    const value = ToolArguments.readNonBlank(input, this.argument);
    const others: Record<string, string> = {};
    for (const [argument, field] of this.optionals)
      if (input.hasField(argument))
        others[field] = ToolArguments.readNonBlank(input, argument);
    const token = this.senders.senderTokenOf(call.session);
    if (Object.isNull(token))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.flagNoRunningTurn));
    call.markSending();
    try {
      const result = await this.handler.handleAsync(new RequestContext(Resources.toolsClient,
        { [ProtocolResources.senderTokenField]: token, [this.field]: value, ...others }, call.signal, Resources.toolsConnection));
      return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(this.descriptor.name))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }
}
