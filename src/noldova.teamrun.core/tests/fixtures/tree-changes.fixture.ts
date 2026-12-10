/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { JsonReader } from "@noldova/context.json";
import { Assert } from "@noldova/context.testing";
import type { MessageDetail } from "@noldova/teamrun.protocol";

import { TreeChange } from "./tree-change.fixture.js";

export class TreeChanges {
  public readonly files: readonly string[];
  public readonly changes: readonly TreeChange[];
  public readonly source: string;

  public constructor(files: readonly string[], changes: readonly TreeChange[], source: string) {
    this.files = files;
    this.changes = changes;
    this.source = source;
  }

  public static of(detail: MessageDetail | undefined): TreeChanges {
    Assert.isDefined(detail);
    const reader = JsonReader.fromValue(detail.payload);
    return new TreeChanges(reader.readStringArray("files"), reader.readObjectArray("changes").map(t => TreeChange.fromJson(t)), reader.readString("source"));
  }
}
