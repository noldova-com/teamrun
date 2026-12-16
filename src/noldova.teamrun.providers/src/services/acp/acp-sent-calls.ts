/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class AcpSentCalls {
  private readonly calls: Map<string, JsonObject> = new Map();

  public note(id: string, update: JsonObject): void {
    const status = update[Resources.statusField];
    if (Object.isString(status) && Resources.acpEndedToolStatuses.includes(status))
      this.calls.delete(id);
    else
      this.calls.set(id, { ...this.calls.get(id), ...AcpSentCalls.pick(update, t => !Object.isNull(t)) });
  }

  public complete(id: string, request: JsonObject): JsonObject {
    const step = this.calls.get(id);
    const said = Object.keys(AcpSentCalls.pick(request, t => !AcpSentCalls.isEmpty(t)));
    const missing = Object.entries(Object.isUndefined(step) ? {} : AcpSentCalls.pick(step, t => !AcpSentCalls.isEmpty(t))).filter(([field]) => !said.includes(field));
    return missing.length === 0 ? request : { ...request, ...Object.fromEntries(missing) };
  }

  public forget(id: string): void {
    this.calls.delete(id);
  }

  public clear(): void {
    this.calls.clear();
  }

  private static pick(tool: JsonObject, takes: (value: JsonValue) => boolean): JsonObject {
    return Object.fromEntries(Object.entries(tool).filter(([field, value]) => Resources.acpAskedCallFields.includes(field) && takes(value)));
  }

  private static isEmpty(value: JsonValue): boolean {
    return Object.isNull(value) || Object.isString(value) && String.isNullOrWhitespace(value) || Object.isObject(value) && Object.keys(value).length === 0;
  }
}
