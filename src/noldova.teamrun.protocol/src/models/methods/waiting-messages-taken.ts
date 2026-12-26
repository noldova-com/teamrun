/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { LeftMessage } from "./left-message.js";

export class WaitingMessagesTaken {
  public readonly fromPerson: number;
  public readonly fromOthers: number;
  public readonly left: readonly LeftMessage[];

  public constructor(fromPerson: number, fromOthers: number, left: readonly LeftMessage[]) {
    this.fromPerson = fromPerson;
    this.fromOthers = fromOthers;
    this.left = [...left];
  }

  public static fromJson(value: unknown, path?: string): WaitingMessagesTaken {
    const reader = JsonReader.fromValue(value, path);
    return new WaitingMessagesTaken(reader.readInteger(Resources.fromPersonField), reader.readInteger(Resources.fromOthersField),
      reader.readObjectArray(Resources.leftField).map(t => LeftMessage.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.fromPersonField]: this.fromPerson,
      [Resources.fromOthersField]: this.fromOthers,
      [Resources.leftField]: this.left.map(t => t.toJson())
    };
  }
}
