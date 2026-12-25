/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class ReplyCalls {
  private readonly details: readonly JsonObject[];

  public constructor(details: readonly JsonObject[]) {
    this.details = details;
  }

  public get showsSomething(): boolean {
    return this.details.some(t => ReplyCalls.showsPage(t) && this.isDone(t)) || this.hasUnsent();
  }

  private hasUnsent(): boolean {
    const sends = this.details.filter(t => ReplyCalls.sendsMessage(t));
    return sends.some((t, index) => !this.isDone(t) && !sends.slice(index + 1).some(u => this.isDone(u) && ReplyCalls.redoes(u, t)));
  }

  private isDone(call: JsonObject): boolean {
    const id = ReplyCalls.fieldOf(call, ProtocolResources.toolUseIdField);
    const answers = Object.isUndefined(id) ? [] : this.details.filter(t => t !== call && ReplyCalls.fieldOf(t, ProtocolResources.toolUseIdField) === id);
    if ([call, ...answers].some(t => [ProtocolResources.isErrorField, ProtocolResources.deniedField].some(u => ReplyCalls.fieldOf(t, u) === true)))
      return false;
    const status = ReplyCalls.fieldOf(call, ProtocolResources.statusField);
    return Object.isString(status) ? status === Resources.completedToolStatus
      : Object.isUndefined(id) || answers.length > 0 || !Object.isUndefined(ReplyCalls.fieldOf(call, ProtocolResources.outputField));
  }

  private static showsPage(detail: JsonObject): boolean {
    const tool = ReplyCalls.fieldOf(detail, ProtocolResources.toolField);
    const server = ReplyCalls.fieldOf(detail, ProtocolResources.serverField);
    return Object.isString(tool) && Resources.shownPageTool.test(tool) && (!Object.isString(server) || server === ProtocolResources.mcpServerName);
  }

  private static sendsMessage(detail: JsonObject): boolean {
    return Resources.sendTargets.has(ReplyCalls.toolOf(detail)) && !Object.isUndefined(ReplyCalls.inputOf(detail)[ProtocolResources.textField]);
  }

  private static redoes(later: JsonObject, failed: JsonObject): boolean {
    const tool = ReplyCalls.toolOf(failed);
    const [sent, asked] = [ReplyCalls.inputOf(later), ReplyCalls.inputOf(failed)];
    return ReplyCalls.toolOf(later) === tool && Resources.sendTargets.get(tool)?.every(t => Object.isString(asked[t]) && sent[t] === asked[t]) === true;
  }

  private static toolOf(detail: JsonObject): string {
    return String(ReplyCalls.fieldOf(detail, ProtocolResources.servedToolField));
  }

  private static inputOf(detail: JsonObject): JsonObject {
    const input = ReplyCalls.fieldOf(detail, ProtocolResources.servedInputField);
    return ReplyCalls.isObject(input) ? input : {};
  }

  private static fieldOf(detail: JsonObject, field: string): JsonValue | undefined {
    const payload = detail[ProtocolResources.payloadField];
    return ReplyCalls.isObject(payload) ? payload[field] : undefined;
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
