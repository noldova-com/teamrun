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

export class DailyBackup {
  public readonly file: string | null;
  public readonly madeAt: string | null;
  public readonly size: number | null;
  public readonly problem: string | null;

  public constructor(file: string | null, madeAt: string | null, size: number | null, problem: string | null) {
    if (!Object.isNull(file))
      ArgumentException.throwIfNullOrWhitespace(file, Resources.fileField);
    if (!Object.isNull(madeAt))
      ArgumentException.throwIfNullOrWhitespace(madeAt, Resources.madeAtField);
    if (!Object.isNull(size))
      ArgumentOutOfRangeException.throwIfNegative(size, Resources.sizeField);
    if (!Object.isNull(problem))
      ArgumentException.throwIfNullOrWhitespace(problem, Resources.problemField);

    this.file = file;
    this.madeAt = madeAt;
    this.size = size;
    this.problem = problem;
  }

  public static fromJson(value: unknown, path?: string): DailyBackup {
    const reader = JsonReader.fromValue(value, path);
    return new DailyBackup(Object.isNull(reader.readNullableString(Resources.fileField)) ? null : reader.readNonBlankString(Resources.fileField),
      Object.isNull(reader.readNullableString(Resources.madeAtField)) ? null : reader.readNonBlankString(Resources.madeAtField),
      reader.readNullableInteger(Resources.sizeField, 0),
      Object.isNull(reader.readNullableString(Resources.problemField)) ? null : reader.readNonBlankString(Resources.problemField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.fileField]: this.file,
      [Resources.madeAtField]: this.madeAt,
      [Resources.sizeField]: this.size,
      [Resources.problemField]: this.problem
    };
  }
}
