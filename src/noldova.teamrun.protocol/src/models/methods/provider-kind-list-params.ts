/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ProviderKindListParams {
  public readonly refresh: boolean;

  public constructor(refresh: boolean) {
    this.refresh = refresh;
  }

  public static fromJson(value: unknown, path?: string): ProviderKindListParams {
    return new ProviderKindListParams(JsonReader.fromValue(value, path).readBoolean(Resources.refreshField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.refreshField]: this.refresh
    };
  }
}
