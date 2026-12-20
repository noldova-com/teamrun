/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { access, readFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { VersionSetter } from "../packages/version-setter.ts";
import type { ICheck } from "./interfaces/i-check.ts";

export class UpdateDataCheck implements ICheck {
  public static readonly FOLDER: string = "src/noldova.teamrun.runtime/tests/data/updates";
  public static readonly CONTENTS_FILE: string = "contents.json";
  private static readonly RELEASE_PATTERN: RegExp = /^## (\d+\.\d+\.\d+)$/gmu;

  private readonly root: string;

  public readonly title: string = "Update data";

  public constructor(root: string) {
    this.root = root;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const changelog = await readFile(path.join(this.root, VersionSetter.CHANGELOG_FILE), "utf8");
    const [newest, previous] = [...changelog.matchAll(UpdateDataCheck.RELEASE_PATTERN)].map(t => t[1]);
    if (Object.isUndefined(previous)) {
      output.write(`${VersionSetter.CHANGELOG_FILE} names no release before the newest one, so none needs its update data.\n`);
      return true;
    }
    const file = `${UpdateDataCheck.FOLDER}/${previous}/${UpdateDataCheck.CONTENTS_FILE}`;
    try {
      await access(path.join(this.root, file));
    }
    catch (error) {
      output.write(`${file} can't be read: ${error instanceof Error ? error.message : String(error)}\n`);
      output.write(`${VersionSetter.CHANGELOG_FILE} names ${newest}, so the data ${previous} saved must be there for the update test: `
        + `run "npm run update-data -- <released commit of ${previous}>" on a Linux machine, as README.md says, and commit the folder it writes.\n`);
      return false;
    }
    output.write(`The data of ${previous}, the release before ${newest}, is there for the update test.\n`);
    return true;
  }
}
