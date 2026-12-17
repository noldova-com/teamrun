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
  private readonly keys: Map<string, string> = new Map();

  public note(key: string, scope: string | null, id: string, update: JsonObject): void {
    const pair = AcpSentCalls.pairOf(scope, id);
    const status = update[Resources.statusField];
    if (Object.isString(status) && Resources.acpEndedToolStatuses.includes(status)) {
      this.calls.delete(pair);
      this.keys.delete(pair);
    }
    else {
      this.calls.set(pair, { ...this.calls.get(pair), ...AcpSentCalls.pick(update, t => !Object.isNull(t)) });
      this.keys.set(pair, key);
    }
  }

  public complete(scope: string | null, id: string, request: JsonObject): JsonObject {
    const step = this.calls.get(AcpSentCalls.pairOf(scope, id));
    const said = Object.keys(AcpSentCalls.pick(request, t => !AcpSentCalls.isEmpty(t)));
    const missing = Object.entries(Object.isUndefined(step) ? {} : AcpSentCalls.pick(step, t => !AcpSentCalls.isEmpty(t))).filter(([field]) => !said.includes(field));
    return missing.length === 0 ? request : { ...request, ...Object.fromEntries(missing) };
  }

  public forget(key: string): void {
    for (const [pair, owner] of this.keys)
      if (owner === key) {
        this.calls.delete(pair);
        this.keys.delete(pair);
      }
  }

  public clear(): void {
    this.calls.clear();
    this.keys.clear();
  }

  private static pairOf(scope: string | null, id: string): string {
    const prefix = Object.isNull(scope) ? null : `${scope}${Resources.requestIdSeparator}`;
    return JSON.stringify([scope, Object.isNull(prefix) || !id.startsWith(prefix) ? id : id.slice(prefix.length)]);
  }

  private static pick(tool: JsonObject, takes: (value: JsonValue) => boolean): JsonObject {
    return Object.fromEntries(Object.entries(tool).filter(([field, value]) => Resources.acpAskedCallFields.includes(field) && takes(value)));
  }

  private static isEmpty(value: JsonValue): boolean {
    return Object.isNull(value) || Object.isString(value) && String.isNullOrWhitespace(value) || Object.isObject(value) && Object.keys(value).length === 0;
  }
}
