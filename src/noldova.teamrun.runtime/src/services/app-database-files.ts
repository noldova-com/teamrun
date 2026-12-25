/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

import { DataDirectory } from "@noldova/desktop.runtime";

import { Resources } from "../resources.js";

export class AppDatabaseFiles {
  private readonly directory: DataDirectory;

  public constructor(moduleFolder: string) {
    this.directory = new DataDirectory(dirname(dirname(moduleFolder)));
  }

  public list(): readonly string[] {
    const { ownershipDatabase, shellDatabase, backupsFolder, modulesFolder } = this.directory;
    const folders = AppDatabaseFiles.namesIn(modulesFolder).map(t => join(modulesFolder, t));
    return [ownershipDatabase, shellDatabase, join(backupsFolder, Resources.backupGuardFileName),
      ...folders.flatMap(t => AppDatabaseFiles.namesIn(t).filter(u => u.endsWith(Resources.databaseFileExtension)).map(u => join(t, u)))];
  }

  private static namesIn(folder: string): readonly string[] {
    return statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true ? readdirSync(folder) : [];
  }
}
