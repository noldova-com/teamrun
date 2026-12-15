/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class DraftWriteId {
  public readonly windowKey: string;
  public readonly id: string;

  public constructor(windowKey: string, id: string) {
    ArgumentException.throwIfNullOrWhitespace(windowKey, Resources.windowKeyField);
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);

    this.windowKey = windowKey;
    this.id = id;
  }

  public static fromReader(reader: JsonReader): DraftWriteId {
    return new DraftWriteId(reader.readNonBlankString(Resources.windowKeyField), reader.readNonBlankString(Resources.idField));
  }

  public toJson(): JsonObject {
    return { [Resources.windowKeyField]: this.windowKey, [Resources.idField]: this.id };
  }
}
