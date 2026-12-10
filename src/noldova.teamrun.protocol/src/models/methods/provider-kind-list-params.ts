/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ProviderKindListParams {
  public readonly refresh: boolean;

  public constructor(refresh: boolean = false) {
    this.refresh = refresh;
  }

  public static fromJson(value: unknown, path?: string): ProviderKindListParams {
    if (Object.isNull(value))
      return new ProviderKindListParams();
    const reader = JsonReader.fromValue(value, path);
    return new ProviderKindListParams(reader.hasField(Resources.refreshField) && !Object.isNull(reader.readValue(Resources.refreshField))
      ? reader.readBoolean(Resources.refreshField) : false);
  }

  public toJson(): JsonObject {
    return {
      [Resources.refreshField]: this.refresh
    };
  }
}
