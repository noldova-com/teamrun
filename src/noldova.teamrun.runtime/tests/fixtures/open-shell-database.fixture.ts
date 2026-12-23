/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataDirectory, OwnershipLock, ShellDatabase, ShellMigrations } from "@noldova/desktop.runtime";

import { RecordingOutput } from "./recording-output.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class OpenShellDatabase implements AsyncDisposable {
  public readonly database: ShellDatabase;
  private readonly folder: TemporaryDirectory;
  private readonly lock: OwnershipLock;

  private constructor(folder: TemporaryDirectory, lock: OwnershipLock, database: ShellDatabase) {
    this.folder = folder;
    this.lock = lock;
    this.database = database;
  }

  public static async openAsync(): Promise<OpenShellDatabase> {
    const folder = new TemporaryDirectory();
    const lock = OwnershipLock.acquire(new DataDirectory(folder.path));
    return new OpenShellDatabase(folder, lock, await ShellDatabase.openAsync(lock, ShellMigrations.all, new Date(), new RecordingOutput()));
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.database.shellSaves.endAsync();
    this.database[Symbol.dispose]();
    this.lock[Symbol.dispose]();
    this.folder[Symbol.dispose]();
  }
}
