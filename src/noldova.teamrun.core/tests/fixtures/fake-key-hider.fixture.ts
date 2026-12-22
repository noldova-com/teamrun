/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { IStoredKeyHider } from "@noldova/teamrun.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class FakeKeyHider implements IStoredKeyHider {
  public static readonly KEYS: string = "hunter2";
  private readonly spoils: boolean;

  public constructor(spoils: boolean = false) {
    this.spoils = spoils;
  }

  public hideStep(step: JsonObject): JsonObject | null {
    return this.hide(step);
  }

  public hideRequest(request: JsonObject): JsonObject | null {
    return this.hide(request);
  }

  private hide(record: JsonObject): JsonObject | null {
    const payload = record[ProtocolResources.payloadField] ?? null;
    if (!FakeKeyHider.isJsonObject(payload) || payload["keys"] !== FakeKeyHider.KEYS)
      return null;
    const hidden: JsonObject = JSON.parse(JSON.stringify(record).replaceAll(FakeKeyHider.KEYS, ProtocolResources.maskedText));
    return this.spoils ? { ...hidden, [ProtocolResources.textField]: "Another text" } : hidden;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
