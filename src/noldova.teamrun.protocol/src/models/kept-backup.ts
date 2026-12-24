/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class KeptBackup {
  public readonly id: string | null;
  public readonly madeAt: string;
  public readonly size: number;
  public readonly file: string;

  public constructor(id: string | null, madeAt: string, size: number, file: string) {
    if (!Object.isNull(id))
      ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(madeAt, Resources.madeAtField);
    ArgumentOutOfRangeException.throwIfNegative(size, Resources.sizeField);
    ArgumentException.throwIfNullOrWhitespace(file, Resources.fileField);

    this.id = id;
    this.madeAt = madeAt;
    this.size = size;
    this.file = file;
  }

  public static fromReader(reader: JsonReader): KeptBackup {
    return new KeptBackup(Object.isNull(reader.readNullableString(Resources.idField)) ? null : reader.readNonBlankString(Resources.idField),
      reader.readNonBlankString(Resources.madeAtField), reader.readInteger(Resources.sizeField), reader.readNonBlankString(Resources.fileField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.madeAtField]: this.madeAt,
      [Resources.sizeField]: this.size,
      [Resources.fileField]: this.file
    };
  }
}
