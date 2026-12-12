/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { InstructionKey } from "../../enums/instruction-key.js";
import { Resources } from "../../resources.js";

export class InstructionEditParams {
  public readonly key: InstructionKey;
  public readonly text: string;

  public constructor(key: InstructionKey, text: string) {
    if (!Object.values(InstructionKey).includes(key))
      throw new ArgumentException(Resources.invalidInstructionKey, Resources.instructionKeyField);
    ArgumentException.throwIfNullOrWhitespace(text, Resources.textField);

    this.key = key;
    this.text = text;
  }

  public static fromJson(value: unknown, path?: string): InstructionEditParams {
    const reader = JsonReader.fromValue(value, path);
    return new InstructionEditParams(reader.readOneOf(Resources.instructionKeyField, Object.values(InstructionKey)),
      reader.readNonBlankString(Resources.textField));
  }

  public toJson(): JsonObject {
    return { [Resources.instructionKeyField]: this.key, [Resources.textField]: this.text };
  }
}
