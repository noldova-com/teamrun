/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class CheckCandidate {
  public readonly teammateId: string;
  public readonly name: string;
  public readonly provider: string;
  public readonly isSameProvider: boolean;

  public constructor(teammateId: string, name: string, provider: string, isSameProvider: boolean) {
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);

    this.teammateId = teammateId;
    this.name = name;
    this.provider = provider;
    this.isSameProvider = isSameProvider;
  }

  public static fromJson(value: unknown, path?: string): CheckCandidate {
    return CheckCandidate.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): CheckCandidate {
    return new CheckCandidate(reader.readNonBlankString(Resources.teammateIdField),
      reader.readString(Resources.nameField),
      reader.readString(Resources.providerField),
      reader.readBoolean(Resources.isSameProviderField));
  }

  public toJson(): JsonObject {
    return { teammateId: this.teammateId, name: this.name, provider: this.provider, isSameProvider: this.isSameProvider };
  }
}
