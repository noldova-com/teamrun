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
import { TypedCallReader } from "../services/typed-call.reader.js";

export class MaskedKeys {
  public readonly record: JsonObject;
  public readonly texts: readonly string[];

  public constructor(record: JsonObject, texts: readonly string[]) {
    this.record = record;
    this.texts = texts;
  }

  public static ofInput(input: JsonValue | undefined): MaskedKeys | null {
    return Object.isUndefined(input) || !TypedCallReader.isJsonObject(input) || !Object.isString(input[Resources.terminalIdKey]) ? null
      : MaskedKeys.ofField(input, Resources.terminalKeysKey);
  }

  public static ofField(record: JsonObject, field: string): MaskedKeys | null {
    const text = record[field];
    if (!Object.isString(text))
      return null;
    return MaskedKeys.isHidden(text) ? new MaskedKeys(record, []) : new MaskedKeys({ ...record, [field]: ProtocolResources.maskedText }, [text]);
  }

  public static isHidden(text: string): boolean {
    return String.isNullOrWhitespace(text.replaceAll(ProtocolResources.maskedText, String.empty));
  }

  public in(record: JsonObject, field: string): MaskedKeys {
    return new MaskedKeys({ ...record, [field]: this.record }, this.texts);
  }
}
