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

export class AnsweredFlag {
  public readonly id: string;
  public readonly line: string;

  public constructor(id: string, line: string) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(line, Resources.lineField);

    this.id = id;
    this.line = line;
  }

  public static fromReader(reader: JsonReader): AnsweredFlag {
    return new AnsweredFlag(reader.readNonBlankString(Resources.idField), reader.readNonBlankString(Resources.lineField));
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id, [Resources.lineField]: this.line };
  }
}
