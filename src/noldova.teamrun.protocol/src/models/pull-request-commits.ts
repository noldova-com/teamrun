/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { PullRequestHead } from "./pull-request-head.js";

export class PullRequestCommits {
  public readonly head: PullRequestHead;
  public readonly commitIds: readonly string[];
  public readonly isWhole: boolean;

  public constructor(head: PullRequestHead, commitIds: readonly string[], isWhole: boolean) {
    this.head = head;
    this.commitIds = [...commitIds];
    this.isWhole = isWhole;
  }

  public static fromJson(value: unknown, path?: string): PullRequestCommits {
    return PullRequestCommits.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PullRequestCommits {
    return new PullRequestCommits(PullRequestHead.fromReader(reader), reader.readStringArray(Resources.commitIdsField), reader.readBoolean(Resources.isWholeField));
  }

  public toJson(): JsonObject {
    return { ...this.head.toJson(), [Resources.commitIdsField]: [...this.commitIds], [Resources.isWholeField]: this.isWhole };
  }
}
