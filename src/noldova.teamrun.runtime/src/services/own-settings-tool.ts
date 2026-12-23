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
import type { ISenderTokens } from "@noldova/teamrun.core";
import { RunningSettingsParams } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";

export class OwnSettingsTool implements IToolHandler {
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
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.ownSettingsNoRunningTurn));
    try {
      const result = await this.handler.handleAsync(new RequestContext(Resources.toolsClient, new RunningSettingsParams(token).toJson(), call.signal,
        Resources.toolsConnection));
      return new ToolResult([ToolContent.fromText(JSON.stringify(result), Resources.formatToolOrigin(Resources.ownSettingsTool))]);
    }
    catch (error) {
      throw new ToolFailureException(MethodFailures.ofRefusable(this.moduleId, error));
    }
  }
}
