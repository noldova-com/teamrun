/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import type { FileEdit } from "./file-edit.js";
import { FilePast } from "./file-past.js";
import { FilePathKey } from "./file-path-key.js";

export class FileChangeSummary {
  public readonly path: string;
  public readonly kind: string;
  public readonly additions: number;
  public readonly deletions: number;
  public readonly hasDiff: boolean;
  public readonly commandOutput: boolean;
  public readonly earlierPaths: readonly string[];
  public readonly past: FilePast;

  public constructor(path: string, kind: string, additions: number, deletions: number, hasDiff: boolean, commandOutput: boolean = false,
    earlierPaths: readonly string[] = [], past: FilePast | null = null) {
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    for (const [name, count] of [[Resources.additionsField, additions], [Resources.deletionsField, deletions]] as const)
      if (!Number.isInteger(count) || count < 0)
        throw new ArgumentOutOfRangeException(name, count);

    this.path = path;
    this.kind = kind;
    this.additions = additions;
    this.deletions = deletions;
    this.hasDiff = hasDiff;
    this.commandOutput = commandOutput;
    this.earlierPaths = earlierPaths;
    this.past = past ?? FilePast.plainOf(path, kind, earlierPaths);
  }

  public get startPath(): string {
    return this.earlierPaths[0] ?? this.path;
  }

  public get isBackInPlace(): boolean {
    return this.kind === Resources.moveKind && this.earlierPaths.length > 0 && FilePathKey.slashed(this.startPath) === FilePathKey.slashed(this.path);
  }

  public static fromEdit(edit: FileEdit, commandOutput: boolean = false): FileChangeSummary {
    return new FileChangeSummary(edit.path, edit.kind, edit.additions, edit.deletions, edit.hasDiff, commandOutput, edit.earlierPaths, edit.past);
  }

  public static fromJson(value: unknown, path?: string): FileChangeSummary {
    return FileChangeSummary.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): FileChangeSummary {
    const path = reader.readNonBlankString(Resources.pathField);
    const kind = reader.readString(Resources.kindField);
    const earlierPaths = reader.hasField(Resources.earlierPathsField) ? reader.readStringArray(Resources.earlierPathsField) : [];
    return new FileChangeSummary(path, kind,
      reader.readInteger(Resources.additionsField), reader.readInteger(Resources.deletionsField), reader.readBoolean(Resources.hasDiffField),
      reader.hasField(Resources.commandOutputField) && reader.readBoolean(Resources.commandOutputField),
      earlierPaths, reader.hasField(Resources.pastField)
        ? FilePast.fromReader(reader.readObject(Resources.pastField), FilePast.plainOf(path, kind, earlierPaths)) : null);
  }

  public toJson(): JsonObject {
    const past = this.past.toJson(FilePast.plainOf(this.path, this.kind, this.earlierPaths));
    return { [Resources.pathField]: this.path, [Resources.kindField]: this.kind, [Resources.additionsField]: this.additions,
      [Resources.deletionsField]: this.deletions, [Resources.hasDiffField]: this.hasDiff, [Resources.commandOutputField]: this.commandOutput,
      ...this.earlierPaths.length === 0 ? {} : { [Resources.earlierPathsField]: this.earlierPaths },
      ...Object.keys(past).length === 0 ? {} : { [Resources.pastField]: past } };
  }
}
