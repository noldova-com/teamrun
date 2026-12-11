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

export class ApiKeyRenameParams {
  public readonly apiKeyId: string;
  public readonly label: string;

  public constructor(apiKeyId: string, label: string) {
    ArgumentException.throwIfNullOrWhitespace(apiKeyId, Resources.apiKeyIdField);
    ArgumentException.throwIfNullOrWhitespace(label, Resources.labelField);

    this.apiKeyId = apiKeyId;
    this.label = label;
  }

  public static fromJson(value: unknown, path?: string): ApiKeyRenameParams {
    const reader = JsonReader.fromValue(value, path);
    return new ApiKeyRenameParams(reader.readNonBlankString(Resources.apiKeyIdField), reader.readNonBlankString(Resources.labelField));
  }

  public toJson(): JsonObject {
    return { [Resources.apiKeyIdField]: this.apiKeyId, [Resources.labelField]: this.label };
  }
}
