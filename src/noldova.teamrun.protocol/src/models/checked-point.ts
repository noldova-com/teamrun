/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class CheckedPoint {
  public readonly text: string;
  public readonly reply: string | null;
  public readonly path: string | null;
  public readonly line: number | null;

  public constructor(text: string, reply: string | null, path: string | null, line: number | null) {
    this.text = text;
    this.reply = reply;
    this.path = path;
    this.line = line;
  }

  public static fromJson(value: unknown, path?: string): CheckedPoint {
    return CheckedPoint.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): CheckedPoint {
    return new CheckedPoint(reader.readString(Resources.textField),
      reader.readNullableString(Resources.replyField),
      reader.readNullableString(Resources.pathField),
      reader.readNullableInteger(Resources.lineField));
  }

  public toJson(): JsonObject {
    return { text: this.text, reply: this.reply, path: this.path, line: this.line };
  }
}
