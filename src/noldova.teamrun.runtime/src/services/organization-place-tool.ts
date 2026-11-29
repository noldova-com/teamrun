/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IMethodHandler, type IToolHandler, RequestContext, type ToolCall, ToolContent, ToolFailure, ToolFailureCode, ToolFailureException,
  ToolResult } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Resources as CoreResources } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";

export class OrganizationPlaceTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly handler: IMethodHandler;

  public constructor(moduleId: string, handler: IMethodHandler) {
    this.moduleId = moduleId;
    this.handler = handler;
  }

  public static callerOf(call: ToolCall): string {
    const scoped = call.scope.split(CoreResources.toolScopeSeparator)[1] ?? CoreResources.defaultToolScope;
    if (scoped === CoreResources.defaultToolScope)
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.teammateOnlyRefused));
    return scoped;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const payload = { [Resources.teammateIdField]: OrganizationPlaceTool.callerOf(call) };
    try {
      const result = await this.handler.handleAsync(new RequestContext(Resources.toolsClient, payload, call.signal, Resources.toolsConnection));
      return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(Resources.organizationPlaceTool))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }
}
