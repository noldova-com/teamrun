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

export class FileChangeSummary {
  public readonly path: string;
  public readonly kind: string;
  public readonly additions: number;
  public readonly deletions: number;
  public readonly hasDiff: boolean;
  public readonly commandOutput: boolean;

  public constructor(path: string, kind: string, additions: number, deletions: number, hasDiff: boolean, commandOutput: boolean = false) {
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
  }

  public static fromEdit(edit: FileEdit, commandOutput: boolean = false): FileChangeSummary {
    return new FileChangeSummary(edit.path, edit.kind, edit.additions, edit.deletions, edit.hasDiff, commandOutput);
  }

  public static fromJson(value: unknown, path?: string): FileChangeSummary {
    return FileChangeSummary.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): FileChangeSummary {
    return new FileChangeSummary(reader.readNonBlankString(Resources.pathField), reader.readString(Resources.kindField),
      reader.readInteger(Resources.additionsField), reader.readInteger(Resources.deletionsField), reader.readBoolean(Resources.hasDiffField),
      reader.hasField(Resources.commandOutputField) && reader.readBoolean(Resources.commandOutputField));
  }

  public toJson(): JsonObject {
    return { [Resources.pathField]: this.path, [Resources.kindField]: this.kind, [Resources.additionsField]: this.additions,
      [Resources.deletionsField]: this.deletions, [Resources.hasDiffField]: this.hasDiff, [Resources.commandOutputField]: this.commandOutput };
  }
}
