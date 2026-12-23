/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { PersonFlag } from "../person-flag.js";

export class PersonFlagList {
  public readonly flags: readonly PersonFlag[];

  public constructor(flags: readonly PersonFlag[]) {
    this.flags = [...flags];
  }

  public static fromJson(value: unknown, path?: string): PersonFlagList {
    return new PersonFlagList(JsonReader.fromValue(value, path).readObjectArray(Resources.flagsField).map(t => PersonFlag.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.flagsField]: this.flags.map(t => t.toJson())
    };
  }
}
