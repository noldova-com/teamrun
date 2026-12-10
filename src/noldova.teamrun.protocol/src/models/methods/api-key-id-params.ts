/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ApiKeyIdParams {
  public readonly apiKeyId: string;

  public constructor(apiKeyId: string) {
    ArgumentException.throwIfNullOrWhitespace(apiKeyId, Resources.apiKeyIdField);

    this.apiKeyId = apiKeyId;
  }

  public static fromJson(value: unknown, path?: string): ApiKeyIdParams {
    return new ApiKeyIdParams(JsonReader.fromValue(value, path).readNonBlankString(Resources.apiKeyIdField));
  }

  public toJson(): JsonObject {
    return { [Resources.apiKeyIdField]: this.apiKeyId };
  }
}
