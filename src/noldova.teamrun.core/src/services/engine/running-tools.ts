/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { JsonObjects } from "../../models/json-objects.js";
import type { TurnDetail } from "../../models/turn-detail.js";
import { ToolWindows } from "./tool-windows.js";

export class RunningTools {
  private readonly running: Set<string> = new Set();

  public get isAny(): boolean {
    return this.running.size > 0;
  }

  public note(detail: TurnDetail): boolean {
    const payload = JsonObjects.is(detail.payload) ? detail.payload : null;
    const toolUseId = payload?.[ProtocolResources.toolUseIdField];
    const key = Object.isString(toolUseId) ? toolUseId : detail.providerItemId;
    if (Object.isNull(key) || !Object.isNull(detail.parentItemId))
      return false;
    if (!ToolWindows.isTool(detail, payload) || ToolWindows.hasEnded(payload) || ToolWindows.keepsRunning(payload)) {
      this.running.delete(key);
      return false;
    }
    const isNew = !this.running.has(key);
    this.running.add(key);
    return isNew;
  }
}
