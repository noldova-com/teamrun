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

export class ProviderApiKeySetParams {
  public readonly providerId: string;
  public readonly apiKeyId: string | null;

  public constructor(providerId: string, apiKeyId: string | null) {
    ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);
    if (!Object.isNull(apiKeyId))
      ArgumentException.throwIfNullOrWhitespace(apiKeyId, Resources.apiKeyIdField);

    this.providerId = providerId;
    this.apiKeyId = apiKeyId;
  }

  public static fromJson(value: unknown, path?: string): ProviderApiKeySetParams {
    const reader = JsonReader.fromValue(value, path);
    return new ProviderApiKeySetParams(reader.readNonBlankString(Resources.providerIdField), reader.readNullableString(Resources.apiKeyIdField));
  }

  public toJson(): JsonObject {
    return { [Resources.providerIdField]: this.providerId, [Resources.apiKeyIdField]: this.apiKeyId };
  }
}
