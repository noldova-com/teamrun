/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { KeptBackup } from "./kept-backup.js";

export class DailyBackup {
  public readonly file: string | null;
  public readonly madeAt: string | null;
  public readonly size: number | null;
  public readonly problem: string | null;
  public readonly kept: readonly KeptBackup[];
  public readonly stoppedSince: string | null;

  public constructor(file: string | null, madeAt: string | null, size: number | null, problem: string | null, kept: readonly KeptBackup[] = [],
    stoppedSince: string | null = null) {
    if (!Object.isNull(file))
      ArgumentException.throwIfNullOrWhitespace(file, Resources.fileField);
    if (!Object.isNull(madeAt))
      ArgumentException.throwIfNullOrWhitespace(madeAt, Resources.madeAtField);
    if (!Object.isNull(size))
      ArgumentOutOfRangeException.throwIfNegative(size, Resources.sizeField);
    if (!Object.isNull(problem))
      ArgumentException.throwIfNullOrWhitespace(problem, Resources.problemField);
    if (!Object.isNull(stoppedSince))
      ArgumentException.throwIfNullOrWhitespace(stoppedSince, Resources.stoppedSinceField);

    this.file = file;
    this.madeAt = madeAt;
    this.size = size;
    this.problem = problem;
    this.kept = [...kept];
    this.stoppedSince = stoppedSince;
  }

  public static fromJson(value: unknown, path?: string): DailyBackup {
    const reader = JsonReader.fromValue(value, path);
    return new DailyBackup(Object.isNull(reader.readNullableString(Resources.fileField)) ? null : reader.readNonBlankString(Resources.fileField),
      Object.isNull(reader.readNullableString(Resources.madeAtField)) ? null : reader.readNonBlankString(Resources.madeAtField),
      reader.readNullableInteger(Resources.sizeField),
      Object.isNull(reader.readNullableString(Resources.problemField)) ? null : reader.readNonBlankString(Resources.problemField),
      reader.readObjectArray(Resources.keptField).map(t => KeptBackup.fromReader(t)),
      Object.isNull(reader.readNullableString(Resources.stoppedSinceField)) ? null : reader.readNonBlankString(Resources.stoppedSinceField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.fileField]: this.file,
      [Resources.madeAtField]: this.madeAt,
      [Resources.sizeField]: this.size,
      [Resources.problemField]: this.problem,
      [Resources.keptField]: this.kept.map(t => t.toJson()),
      [Resources.stoppedSinceField]: this.stoppedSince
    };
  }
}
