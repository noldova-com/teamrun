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

import { ProviderUse } from "../enums/provider-use.js";
import { Resources } from "../resources.js";
import { TeammateFallback } from "./teammate-fallback.js";

export class ProviderRemovalEffect {
  public readonly teammateId: string;
  public readonly use: ProviderUse;
  public readonly goesOnWith: TeammateFallback | null;

  public constructor(teammateId: string, use: ProviderUse, goesOnWith: TeammateFallback | null) {
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);

    this.teammateId = teammateId;
    this.use = use;
    this.goesOnWith = goesOnWith;
  }

  public static fromJson(value: unknown, path?: string): ProviderRemovalEffect {
    const reader = JsonReader.fromValue(value, path);
    const goesOnWith = reader.readNullableObject(Resources.goesOnWithField);
    return new ProviderRemovalEffect(reader.readNonBlankString(Resources.teammateIdField), reader.readOneOf(Resources.useField, Object.values(ProviderUse)),
      Object.isNull(goesOnWith) ? null : TeammateFallback.fromReader(goesOnWith));
  }

  public toJson(): JsonObject {
    return {
      [Resources.teammateIdField]: this.teammateId,
      [Resources.useField]: this.use,
      [Resources.goesOnWithField]: this.goesOnWith?.toJson() ?? null
    };
  }
}
