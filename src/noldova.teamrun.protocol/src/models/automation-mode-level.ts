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

import { Resources } from "../resources.js";

export class AutomationModeLevel {
  public readonly kind: string;
  public readonly id: string | null;
  public readonly level: number | null;

  public constructor(kind: string, id: string | null, level: number | null) {
    ArgumentException.throwIfNullOrWhitespace(kind, Resources.kindField);

    this.kind = kind;
    this.id = id;
    this.level = level;
  }

  public static fromReader(reader: JsonReader): AutomationModeLevel {
    return new AutomationModeLevel(reader.readNonBlankString(Resources.kindField), reader.readNullableString(Resources.idField),
      reader.readNullableInteger(Resources.modeLevelField));
  }

  public toJson(): JsonObject {
    return { [Resources.kindField]: this.kind, [Resources.idField]: this.id, [Resources.modeLevelField]: this.level };
  }
}
