/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { type IScratchTrash, ScratchTrashOutcome } from "@noldova/teamrun.core";

import type { ISystemTrash } from "../interfaces/i-system-trash.js";

export class RuntimeScratchTrash implements IScratchTrash {
  private readonly trash: ISystemTrash;

  public constructor(trash: ISystemTrash) {
    this.trash = trash;
  }

  public async moveAsync(folder: string, name: string): Promise<ScratchTrashOutcome> {
    try {
      await this.trash.moveAsync(folder, name);
      return ScratchTrashOutcome.Moved;
    }
    catch (error) {
      if (!(error instanceof MethodFailureException))
        throw error;
      return error.failure.code === FailureCode.NotFound ? ScratchTrashOutcome.Gone : ScratchTrashOutcome.Refused;
    }
  }
}
