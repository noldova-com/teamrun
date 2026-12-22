/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class LimitPool {
  public readonly id: string;
  public readonly displayName: string;
  public readonly modelPrefix: string;

  public constructor(id: string, displayName: string, modelPrefix: string) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(displayName, Resources.displayNameField);

    this.id = id;
    this.displayName = displayName;
    this.modelPrefix = modelPrefix;
  }

  public static fromReader(reader: JsonReader): LimitPool {
    return new LimitPool(reader.readNonBlankString(Resources.idField), reader.readNonBlankString(Resources.displayNameField), reader.readString(Resources.modelPrefixField));
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id, [Resources.displayNameField]: this.displayName, [Resources.modelPrefixField]: this.modelPrefix };
  }
}
