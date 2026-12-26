/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class LeftMessage {
  public readonly from: string | null;
  public readonly reason: string;

  public constructor(from: string | null, reason: string) {
    ArgumentException.throwIfNullOrWhitespace(reason, Resources.reasonField);

    this.from = from;
    this.reason = reason;
  }

  public static fromReader(reader: JsonReader): LeftMessage {
    return new LeftMessage(reader.readNullableString(Resources.fromField), reader.readNonBlankString(Resources.reasonField));
  }

  public toJson(): JsonObject {
    return { [Resources.fromField]: this.from, [Resources.reasonField]: this.reason };
  }
}
