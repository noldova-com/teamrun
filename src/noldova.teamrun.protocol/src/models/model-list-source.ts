/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ModelListSource {
  public readonly providerId: string;
  public readonly workingDirectory: string | null;

  public constructor(providerId: string, workingDirectory: string | null) {
    ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);

    this.providerId = providerId;
    this.workingDirectory = workingDirectory;
  }

  public get key(): string {
    return JSON.stringify([this.providerId, this.workingDirectory]);
  }

  public static fromJson(value: unknown, path?: string): ModelListSource {
    const reader = JsonReader.fromValue(value, path);
    return new ModelListSource(reader.readNonBlankString(Resources.providerIdField), reader.readNullableString(Resources.workingDirectoryField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.providerIdField]: this.providerId,
      [Resources.workingDirectoryField]: this.workingDirectory
    };
  }
}
