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

import { InstructionKey } from "../enums/instruction-key.js";
import { Resources } from "../resources.js";

// A text TeamRun adds to what a teammate receives: its default, with {variable} tokens for the values TeamRun fills in, and the person's edit
// of it with the default it was edited from, which differs from the current default once TeamRun ships a new one.
export class Instruction {
  public readonly key: InstructionKey;
  public readonly name: string;
  public readonly when: string;
  public readonly defaultText: string;
  public readonly text: string | null;
  public readonly baseText: string | null;
  public readonly locked: boolean;
  public readonly variables: readonly string[];
  public readonly defaultChanged: boolean;

  public constructor(key: InstructionKey, name: string, when: string, defaultText: string, text: string | null, baseText: string | null, locked: boolean,
    variables: readonly string[]) {
    if (!Object.values(InstructionKey).includes(key))
      throw new ArgumentException(Resources.invalidInstructionKey, Resources.instructionKeyField);
    ArgumentException.throwIfNullOrWhitespace(name, Resources.nameField);
    ArgumentException.throwIfNullOrWhitespace(when, Resources.whenField);
    ArgumentException.throwIfNullOrWhitespace(defaultText, Resources.defaultTextField);
    if (Object.isNull(text) !== Object.isNull(baseText))
      throw new ArgumentException(Resources.instructionBaseWithoutText, Resources.baseTextField);
    if (locked && !Object.isNull(text))
      throw new ArgumentException(Resources.lockedInstructionText, Resources.textField);

    this.key = key;
    this.name = name;
    this.when = when;
    this.defaultText = defaultText;
    this.text = text;
    this.baseText = baseText;
    this.locked = locked;
    this.variables = variables;
    this.defaultChanged = !Object.isNull(baseText) && baseText !== defaultText;
  }

  public static fromJson(value: unknown, path?: string): Instruction {
    const reader = JsonReader.fromValue(value, path);
    return new Instruction(reader.readOneOf(Resources.instructionKeyField, Object.values(InstructionKey)), reader.readNonBlankString(Resources.nameField),
      reader.readNonBlankString(Resources.whenField), reader.readNonBlankString(Resources.defaultTextField), reader.readNullableString(Resources.textField),
      reader.readNullableString(Resources.baseTextField), reader.readBoolean(Resources.lockedField), reader.readStringArray(Resources.variablesField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.instructionKeyField]: this.key,
      [Resources.nameField]: this.name,
      [Resources.whenField]: this.when,
      [Resources.defaultTextField]: this.defaultText,
      [Resources.textField]: this.text,
      [Resources.baseTextField]: this.baseText,
      [Resources.lockedField]: this.locked,
      [Resources.variablesField]: [...this.variables]
    };
  }
}
