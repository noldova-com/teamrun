/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { type IScratchTrash, ScratchTrashOutcome } from "@noldova/teamrun.core";

export class FakeScratchTrash implements IScratchTrash {
  public readonly path: string;
  public readonly asked: string[] = [];
  public readonly refused: Set<string> = new Set();
  public onMove: ((name: string) => Promise<void>) | null = null;

  public constructor(directory: string) {
    this.path = join(directory, "trash");
  }

  public async moveAsync(folder: string, name: string): Promise<ScratchTrashOutcome> {
    this.asked.push(name);
    await this.onMove?.(name);
    if (this.refused.has(name))
      return ScratchTrashOutcome.Refused;
    if (!existsSync(join(folder, name)))
      return ScratchTrashOutcome.Gone;
    mkdirSync(this.path, { recursive: true });
    renameSync(join(folder, name), join(this.path, name));
    return ScratchTrashOutcome.Moved;
  }
}
