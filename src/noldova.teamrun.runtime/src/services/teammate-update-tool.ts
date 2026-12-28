/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IToolHandler, type ToolCall, ToolContent, ToolResult } from "@noldova/desktop.runtime";
import type { ILoweredModes, ITeammatesService } from "@noldova/teamrun.core";
import type { Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class TeammateUpdateTool implements IToolHandler {
  private readonly updater: IToolHandler;
  private readonly teammates: ITeammatesService;
  private readonly modes: ILoweredModes;

  public constructor(updater: IToolHandler, teammates: ITeammatesService, modes: ILoweredModes) {
    this.updater = updater;
    this.teammates = teammates;
    this.modes = modes;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const before = await this.findAsync(call);
    const result = await this.updater.handleAsync(call);
    const after = await this.findAsync(call);
    const lowered = Object.isNull(before) || Object.isNull(after) ? null : await this.modes.loweredModeOfAsync(before, after);
    return Object.isNull(after) || Object.isNull(lowered) ? result
      : new ToolResult([...result.content, ToolContent.fromText(lowered.answerOf(after.name), Resources.formatToolOrigin(Resources.updateTeammateTool))]);
  }

  private async findAsync(call: ToolCall): Promise<Teammate | null> {
    const { [Resources.teammateIdArgument]: teammateId } = call.arguments;
    return Object.isString(teammateId) ? await this.teammates.findAsync(teammateId) : null;
  }
}
