/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { InstructionKey } from "@noldova/teamrun.protocol";

// The person's text for an instruction, with the default it was edited from, so a later default can be told apart and its changes marked.
export class StoredInstructionEdit {
  public readonly key: InstructionKey;
  public readonly text: string;
  public readonly baseText: string;
  public readonly editedAt: string;

  public constructor(key: InstructionKey, text: string, baseText: string, editedAt: string) {
    this.key = key;
    this.text = text;
    this.baseText = baseText;
    this.editedAt = editedAt;
  }
}
