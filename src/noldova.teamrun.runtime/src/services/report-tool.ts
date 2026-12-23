/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IMethodHandler, type IToolHandler, RequestContext, type ToolCall, ToolContent, ToolFailureException,
  ToolResult } from "@noldova/desktop.runtime";
import { JsonReader } from "@noldova/context.json";
import "@noldova/context.core";

import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";
import { OrganizationPlaceTool } from "./organization-place-tool.js";
import type { SendTool } from "./send-tool.js";

export class ReportTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly handler: IMethodHandler;
  private readonly send: SendTool;

  public constructor(moduleId: string, handler: IMethodHandler, send: SendTool) {
    this.moduleId = moduleId;
    this.handler = handler;
    this.send = send;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const input = JsonReader.fromValue(call.arguments);
    const text = ToolArguments.readNonBlank(input, Resources.textArgument);
    const payload = {
      [Resources.teammateIdField]: OrganizationPlaceTool.callerOf(call),
      [Resources.reportIdField]: ToolArguments.readNonBlank(input, Resources.teammateIdArgument),
      [Resources.organizationIdField]: input.hasField(Resources.organizationIdArgument)
        ? ToolArguments.readNonBlank(input, Resources.organizationIdArgument)
        : null
    };
    let opened;
    try {
      opened = JsonReader.fromValue(await this.handler.handleAsync(new RequestContext(Resources.toolsClient, payload, call.signal, Resources.toolsConnection)));
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
    const sent = await this.send.sendToAsync(call, opened.readNonBlankString(Resources.chatIdField), text, Resources.messageReportTool,
      true, call.arguments[Resources.urgentArgument] === true);
    const result = { ...opened.toJson(), [Resources.sentField]: sent };

    return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(Resources.messageReportTool))]);
  }
}
