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

// Names one instruction, or, where a method allows it, none for all of them, as Reset all edits does.
export class InstructionKeyParams {
  public readonly key: InstructionKey | null;

  public constructor(key: InstructionKey | null) {
    if (!Object.isNull(key) && !Object.values(InstructionKey).includes(key))
      throw new ArgumentException(Resources.invalidInstructionKey, Resources.instructionKeyField);

    this.key = key;
  }

  public static fromJson(value: unknown, path?: string): InstructionKeyParams {
    const reader = JsonReader.fromValue(value, path);
    const key = reader.readNullableString(Resources.instructionKeyField);
    return new InstructionKeyParams(Object.isNull(key) ? null : reader.readOneOf(Resources.instructionKeyField, Object.values(InstructionKey)));
  }

  public toJson(): JsonObject {
    return { [Resources.instructionKeyField]: this.key };
  }
}
