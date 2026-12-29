/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader } from "@noldova/context.json";

import { CheckedRunState } from "../enums/checked-run-state.js";
import { Resources } from "../resources.js";

export class CheckedRun {
  public readonly text: string;
  public readonly state: CheckedRunState;
  public readonly output: string;

  public constructor(text: string, state: CheckedRunState, output: string) {
    this.text = text;
    this.state = state;
    this.output = output;
  }

  public static fromJson(value: unknown, path?: string): CheckedRun {
    return CheckedRun.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): CheckedRun {
    return new CheckedRun(reader.readString(Resources.textField),
      reader.readOneOf(Resources.stateField, Object.values(CheckedRunState)),
      reader.readString(Resources.outputField));
  }

  public toJson(): JsonObject {
    return { text: this.text, state: this.state, output: this.output };
  }
}
