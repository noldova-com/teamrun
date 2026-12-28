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

export class WakeLink {
  public readonly from: string;
  public readonly to: string;
  public readonly isMove: boolean;

  public constructor(from: string, to: string, isMove: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(from, Resources.fromField);
    ArgumentException.throwIfNullOrWhitespace(to, Resources.toField);

    this.from = from;
    this.to = to;
    this.isMove = isMove;
  }

  public static fromReader(reader: JsonReader): WakeLink {
    return new WakeLink(reader.readNonBlankString(Resources.fromField), reader.readNonBlankString(Resources.toField),
      reader.hasField(Resources.isMoveField) && reader.readBoolean(Resources.isMoveField));
  }

  public toJson(): JsonObject {
    return { [Resources.fromField]: this.from, [Resources.toField]: this.to, ...this.isMove ? { [Resources.isMoveField]: true } : {} };
  }
}
