/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { Work } from "../work.js";

export class WorkList {
  public readonly working: readonly Work[];
  public readonly finished: readonly Work[];

  public constructor(working: readonly Work[], finished: readonly Work[]) {
    this.working = [...working];
    this.finished = [...finished];
  }

  public static fromJson(value: unknown, path?: string): WorkList {
    const reader = JsonReader.fromValue(value, path);
    return new WorkList(reader.readObjectArray(Resources.workingField).map(t => Work.fromReader(t)),
      reader.readObjectArray(Resources.finishedField).map(t => Work.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.workingField]: this.working.map(t => t.toJson()),
      [Resources.finishedField]: this.finished.map(t => t.toJson())
    };
  }
}
