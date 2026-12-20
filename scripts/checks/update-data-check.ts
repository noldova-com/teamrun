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
  public static readonly DATABASE_FILE: string = "modules/teamrun/teamrun.sqlite.gz";
  public static readonly FIXED_RELEASES: readonly string[] = ["0.0.1", "0.0.10", "0.0.20"];
  private static readonly RELEASE_PATTERN: RegExp = /^## (\d+\.\d+\.\d+)$/gmu;

  private readonly root: string;

  public readonly title: string = "Update data";

  public constructor(root: string) {
    this.root = root;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const changelog = await readFile(path.join(this.root, VersionSetter.CHANGELOG_FILE), "utf8");
    const [newest, previous] = [...changelog.matchAll(UpdateDataCheck.RELEASE_PATTERN)].map(t => t[1]);
    const required = [...new Set([...UpdateDataCheck.FIXED_RELEASES, ...(Object.isUndefined(previous) ? [] : [previous])])];
    let isComplete = true;
    for (const release of required) {
      const reason = release === previous ? `as the release before ${newest}` : "as one of its fixed releases";
      for (const name of [UpdateDataCheck.CONTENTS_FILE, UpdateDataCheck.DATABASE_FILE]) {
        const file = `${UpdateDataCheck.FOLDER}/${release}/${name}`;
        try {
          await access(path.join(this.root, file));
        }
        catch (error) {
          isComplete = false;
          output.write(`${file} can't be read: ${error instanceof Error ? error.message : String(error)}\n`);
          output.write(`The update test needs the data ${release} saved, ${reason}: `
            + `run "npm run update-data -- ${release}" on a Linux machine, as README.md says, and commit the folder it writes.\n`);
        }
      }
    }
    if (!isComplete)
      return false;
    output.write(`The data of ${required.join(", ")} is there for the update test.\n`);
    return true;
  }
}
