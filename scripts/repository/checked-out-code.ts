/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { lstat, readFile, readlink } from "node:fs/promises";
import path from "node:path";

import type { Git } from "./git.ts";

export class CheckedOutCode {
  private static readonly COMMIT_ARGUMENTS: readonly string[] = ["rev-parse", "--verify", "HEAD"];
  private static readonly CHANGES_ARGUMENTS: readonly string[] = ["diff", "--no-ext-diff", "--no-color", "--binary", "--full-index", "HEAD"];
  private static readonly UNTRACKED_ARGUMENTS: readonly string[] = ["ls-files", "-z", "--others", "--exclude-standard", "--", "src"];
  private static readonly HASH: string = "sha256";

  public readonly commit: string;
  public readonly changes: string;

  private constructor(commit: string, changes: string) {
    this.commit = commit;
    this.changes = changes;
  }

  public static async readAsync(root: string, git: Git): Promise<CheckedOutCode> {
    const commit = (await git.readOutputAsync(CheckedOutCode.COMMIT_ARGUMENTS)).trim();
    const changes = createHash(CheckedOutCode.HASH).update(await git.readOutputAsync(CheckedOutCode.CHANGES_ARGUMENTS));
    const untracked = (await git.readOutputAsync(CheckedOutCode.UNTRACKED_ARGUMENTS)).split("\0").filter(t => t.length > 0).toSorted();
    for (const file of untracked)
      changes.update(`\0${file}\0${await CheckedOutCode.hashAsync(path.join(root, file))}`);
    return new CheckedOutCode(commit, changes.digest("hex"));
  }

  private static async hashAsync(file: string): Promise<string> {
    const stats = await lstat(file);
    if (stats.isDirectory())
      return "";
    return createHash(CheckedOutCode.HASH).update(stats.isSymbolicLink() ? await readlink(file) : await readFile(file)).digest("hex");
  }
}
