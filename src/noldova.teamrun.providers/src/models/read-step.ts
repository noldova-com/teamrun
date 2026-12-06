/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { CommandTitleReader } from "../services/command-title.reader.js";
import { UsageValues } from "../services/usage-values.js";

// A file-read tool's step: the language of the file it reads, from the path in its input, for coloring its output, and whether that
// output starts each line with the line's number.
export class ReadStep {
  public readonly path: string;
  public readonly isNumbered: boolean;

  public constructor(path: string, isNumbered: boolean) {
    this.path = path;
    this.isNumbered = isNumbered;
  }

  public static fieldsOf(input: JsonValue, pathField: string, isNumbered: boolean): JsonObject {
    const path = UsageValues.fieldOf(input, pathField);
    return Object.isString(path) ? new ReadStep(path, isNumbered).toJson() : {};
  }

  public toJson(): JsonObject {
    const language = CommandTitleReader.languageOf(this.path);
    if (Object.isNull(language))
      return {};
    return { [ProtocolResources.readOutputLanguageField]: language, ...(this.isNumbered ? { [ProtocolResources.readOutputNumberedField]: true } : {}) };
  }
}
