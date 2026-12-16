/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { InstructionKey } from "@noldova/teamrun.protocol";

export class StoppingInstructionEdits extends Map<string, string> {
  public readonly controller: AbortController = new AbortController();

  public override get(key: string): string | undefined {
    if (key === InstructionKey.RolePrompt)
      this.controller.abort();
    return super.get(key);
  }
}
