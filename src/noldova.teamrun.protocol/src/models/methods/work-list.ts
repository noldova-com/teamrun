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
import { WorkResult } from "../work-result.js";
import { WorkingReply } from "../working-reply.js";

export class WorkList {
  public readonly replies: readonly WorkingReply[];
  public readonly finished: readonly Work[];
  public readonly results: readonly WorkResult[];

  public constructor(replies: readonly WorkingReply[], finished: readonly Work[], results: readonly WorkResult[] = []) {
    this.replies = [...replies];
    this.finished = [...finished];
    this.results = [...results];
  }

  public static fromJson(value: unknown, path?: string): WorkList {
    const reader = JsonReader.fromValue(value, path);
    return new WorkList(reader.readObjectArray(Resources.repliesField).map(t => WorkingReply.fromReader(t)),
      reader.readObjectArray(Resources.finishedField).map(t => Work.fromReader(t)),
      reader.readObjectArray(Resources.resultsField).map(t => WorkResult.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.repliesField]: this.replies.map(t => t.toJson()),
      [Resources.finishedField]: this.finished.map(t => t.toJson()),
      [Resources.resultsField]: this.results.map(t => t.toJson())
    };
  }
}
