/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { ToolSpan } from "./tool-span.js";
import { WorkFolder } from "./work-folder.js";

export class OwedComparison {
  public readonly replyId: string;
  public readonly checkpoint: string;
  public readonly folder: WorkFolder;
  public readonly extraFolders: readonly string[];
  public readonly turnStarted: number;
  public readonly stopped: number;
  public readonly spans: readonly ToolSpan[];
  public readonly reportedKeys: readonly string[];

  public constructor(replyId: string, checkpoint: string, folder: WorkFolder, extraFolders: readonly string[], turnStarted: number, stopped: number,
    spans: readonly ToolSpan[], reportedKeys: readonly string[]) {
    this.replyId = replyId;
    this.checkpoint = checkpoint;
    this.folder = folder;
    this.extraFolders = extraFolders;
    this.turnStarted = turnStarted;
    this.stopped = stopped;
    this.spans = spans;
    this.reportedKeys = reportedKeys;
  }

  public static read(replyId: string, text: string): OwedComparison {
    const reader = JsonReader.parse(text);
    const ends = reader.readNumberArray(Resources.spanEndsField);
    return new OwedComparison(replyId, reader.readString(Resources.owedCheckpointField),
      new WorkFolder(reader.readString(Resources.owedFolderIdField), reader.readString(Resources.owedFolderPathField)),
      reader.readStringArray(Resources.owedExtraFoldersField), reader.readNumber(Resources.turnStartedField), reader.readNumber(Resources.turnStoppedField),
      reader.readNumberArray(Resources.spanStartsField).map((t, index) => new ToolSpan(t, Number(ends[index]))),
      reader.readStringArray(Resources.reportedKeysField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.owedCheckpointField]: this.checkpoint,
      [Resources.owedFolderIdField]: this.folder.id,
      [Resources.owedFolderPathField]: this.folder.path,
      [Resources.owedExtraFoldersField]: [...this.extraFolders],
      [Resources.turnStartedField]: this.turnStarted,
      [Resources.turnStoppedField]: this.stopped,
      [Resources.spanStartsField]: this.spans.map(t => t.start),
      [Resources.spanEndsField]: this.spans.map(t => t.end),
      [Resources.reportedKeysField]: [...this.reportedKeys]
    };
  }
}
