/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class HiddenRequest {
  public readonly summary: string;
  public readonly payload: JsonValue;

  public constructor(summary: string, payload: JsonValue) {
    ArgumentException.throwIfNullOrWhitespace(summary, Resources.summaryField);

    this.summary = summary;
    this.payload = payload;
  }

  public static fromReader(reader: JsonReader): HiddenRequest {
    return new HiddenRequest(reader.readNonBlankString(Resources.summaryField), reader.readValue(Resources.payloadField));
  }

  public toJson(): JsonObject {
    return { [Resources.summaryField]: this.summary, [Resources.payloadField]: this.payload };
  }
}
