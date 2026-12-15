/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { TypedSummary } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class TerminalSecrets {
  private readonly awaiting: Set<string> = new Set();
  private readonly masked: Set<string> = new Set();

  public note(report: JsonObject | null): void {
    const id = report?.[Resources.terminalIdKey];
    const isAwaiting = report?.[Resources.terminalAwaitingSecretKey];
    if (!Object.isString(id) || !Object.isBoolean(isAwaiting))
      return;
    if (isAwaiting)
      this.awaiting.add(id);
    else
      this.awaiting.delete(id);
  }

  public inputOf(callId: string, tool: string, input: JsonValue): JsonValue {
    if (tool !== Resources.terminalWriteTool || !TerminalSecrets.isJsonObject(input) || !Object.isString(input[Resources.terminalKeysKey]))
      return input;
    const id = input[Resources.terminalIdKey];
    if (Object.isString(id) && this.awaiting.has(id))
      this.masked.add(callId);
    return this.masked.has(callId) ? { ...TypedSummary.hideIn(tool, input), [Resources.terminalKeysKey]: CoreResources.maskedSecret } : input;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return typeof value === "object" && !Object.isNull(value) && !Array.isArray(value);
  }
}
