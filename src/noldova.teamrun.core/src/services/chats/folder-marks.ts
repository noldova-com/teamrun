/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstat } from "node:fs/promises";

import "@noldova/context.core";

import type { IFolderIdentity } from "../../interfaces/i-folder-identity.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { NodeTimer } from "../node-timer.js";

export class FolderMarks {
  private readonly statAsync: (path: string) => Promise<IFolderIdentity>;
  private readonly timer: ITimer;
  private readonly reads: Map<string, Promise<string | null>> = new Map();

  public constructor(statAsync: (path: string) => Promise<IFolderIdentity> = t => lstat(t, { bigint: true }), timer: ITimer = new NodeTimer()) {
    this.statAsync = statAsync;
    this.timer = timer;
  }

  public async readAsync(path: string, deadline: number = Resources.folderCheckDeadline): Promise<string | null> {
    const waited = new AbortController();
    const late = this.timer.delayAsync(deadline, waited.signal).then(() => String.empty, () => String.empty);
    try {
      return await Promise.race([this.reads.get(path) ?? this.startAsync(path), late]);
    }
    finally {
      waited.abort();
    }
  }

  private startAsync(path: string): Promise<string | null> {
    const read = this.markAsync(path).finally(() => this.reads.delete(path));
    this.reads.set(path, read);
    return read;
  }

  private async markAsync(path: string): Promise<string | null> {
    try {
      const { ino, birthtimeNs } = await this.statAsync(path);
      return `${ino}:${birthtimeNs}`;
    }
    catch (error) {
      return FileSystemErrors.isMissing(error) ? null : String.empty;
    }
  }
}
