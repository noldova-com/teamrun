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

export class WorkingReply {
  public readonly id: string;
  public readonly asked: string;
  public readonly said: string;
  public readonly startedWith: string;

  public constructor(id: string, asked: string, said: string, startedWith: string) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);

    this.id = id;
    this.asked = asked;
    this.said = said;
    this.startedWith = startedWith;
  }

  public static fromReader(reader: JsonReader): WorkingReply {
    return new WorkingReply(reader.readNonBlankString(Resources.idField), reader.readString(Resources.askedField), reader.readString(Resources.saidField),
      reader.readString(Resources.startedWithField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id, [Resources.askedField]: this.asked, [Resources.saidField]: this.said, [Resources.startedWithField]: this.startedWith
    };
  }
}
