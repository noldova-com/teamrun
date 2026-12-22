/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type IStoredKeyHider, StoredKeyFinding } from "@noldova/teamrun.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class FakeKeyHider implements IStoredKeyHider {
  public static readonly KEYS: string = "hunter2";
  public readonly providerKinds: (string | null)[] = [];
  private readonly spoils: boolean;

  public constructor(spoils: boolean = false) {
    this.spoils = spoils;
  }

  public hideStep(step: JsonObject, providerKind: string | null): StoredKeyFinding {
    this.providerKinds.push(providerKind);
    return this.hide(step);
  }

  public hideRequest(request: JsonObject): StoredKeyFinding {
    return this.hide(request);
  }

  private hide(record: JsonObject): StoredKeyFinding {
    const payload = record[ProtocolResources.payloadField] ?? null;
    const isLeft = FakeKeyHider.isJsonObject(payload) && payload["isLeft"] === true;
    if (!FakeKeyHider.isJsonObject(payload) || payload["keys"] !== FakeKeyHider.KEYS)
      return new StoredKeyFinding(null, isLeft);
    const hidden: JsonObject = JSON.parse(JSON.stringify(record).replaceAll(FakeKeyHider.KEYS, ProtocolResources.maskedText));
    if (Object.isString(payload["paste"]))
      return new StoredKeyFinding({ ...record, [ProtocolResources.payloadField]: { ...payload, keys: ProtocolResources.maskedText, paste: ProtocolResources.maskedText } }, isLeft);
    return new StoredKeyFinding(this.spoils ? { ...hidden, [ProtocolResources.textField]: "Another text" } : hidden, isLeft);
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
