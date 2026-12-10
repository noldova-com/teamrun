/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class SecretMask {
  public readonly secrets: readonly string[];

  public constructor(secrets: readonly string[]) {
    this.secrets = secrets.filter(t => t.length > 0);
  }

  public text(value: string): string {
    return this.secrets.reduce((text, secret) => text.replaceAll(secret, Resources.maskedSecret), value);
  }

  public object(value: JsonObject): JsonObject {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, this.value(entry)]));
  }

  public value(value: JsonValue): JsonValue {
    if (Object.isString(value))
      return this.text(value);
    if (SecretMask.isJsonObject(value))
      return this.object(value);
    return Array.isArray(value) ? value.map(t => this.value(t)) : value;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return typeof value === "object" && !Object.isNull(value) && !Array.isArray(value);
  }
}
