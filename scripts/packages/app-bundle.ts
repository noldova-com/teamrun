/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { cp, rm } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { TemporaryFolder } from "../processes/temporary-folder.ts";
import { PackageException } from "./package.exception.ts";

export class AppBundle {
  private static readonly READ_PACKAGE: string = path.join("node_modules", "@noldova", "browser");
  private static readonly STACKS_FILE: string = "source-stacks.mjs";
  private static readonly COPY_FOLDER_PREFIX: string = "teamrun-app-bundle-";

  private readonly folder: string;
  private readonly folders: TemporaryFolder;

  public constructor(folder: string, folders: TemporaryFolder = new TemporaryFolder()) {
    this.folder = folder;
    this.folders = folders;
  }

  public async forgetAsync(): Promise<void> {
    await rm(path.join(this.folder, AppBundle.STACKS_FILE), { force: true });
  }

  public async runAsync(bundleAsync: () => Promise<number | null>): Promise<number | null> {
    const read = path.join(this.folder, AppBundle.READ_PACKAGE);
    if (!existsSync(read))
      throw new PackageException(`${read} is missing; run npm run install:app and npm run build:app before npm run bundle:app.`);
    const copy = await this.folders.createAsync(process.platform, AppBundle.COPY_FOLDER_PREFIX);
    try {
      await cp(read, copy, { recursive: true });
      const exitCode = await bundleAsync();
      if (exitCode === 0)
        await cp(copy, read, { recursive: true, force: false });
      return exitCode;
    }
    finally {
      await this.folders.removeAsync(copy);
    }
  }
}
