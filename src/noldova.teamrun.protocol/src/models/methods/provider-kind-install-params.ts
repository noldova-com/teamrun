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

export class ProviderKindInstallParams {
  public readonly kind: string;
  public readonly version: string | null;

  public constructor(kind: string, version: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(kind, Resources.kindField);

    this.kind = kind;
    this.version = version;
  }

  public static fromJson(value: unknown, path?: string): ProviderKindInstallParams {
    const reader = JsonReader.fromValue(value, path);
    return new ProviderKindInstallParams(reader.readNonBlankString(Resources.kindField), reader.readOptionalString(Resources.versionField) ?? null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind,
      ...(Object.isNull(this.version) ? {} : { [Resources.versionField]: this.version })
    };
  }
}
