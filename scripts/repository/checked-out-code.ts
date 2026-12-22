/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";

import type { Git } from "./git.ts";

export class CheckedOutCode {
  private static readonly COMMIT_ARGUMENTS: readonly string[] = ["rev-parse", "--verify", "HEAD"];
  private static readonly CHANGES_ARGUMENTS: readonly string[] = ["diff", "--no-ext-diff", "--no-color", "HEAD"];
  private static readonly HASH: string = "sha256";

  public readonly commit: string;
  public readonly changes: string;

  private constructor(commit: string, changes: string) {
    this.commit = commit;
    this.changes = changes;
  }

  public static async readAsync(git: Git): Promise<CheckedOutCode> {
    const commit = (await git.readOutputAsync(CheckedOutCode.COMMIT_ARGUMENTS)).trim();
    const changes = await git.readOutputAsync(CheckedOutCode.CHANGES_ARGUMENTS);
    return new CheckedOutCode(commit, createHash(CheckedOutCode.HASH).update(changes).digest("hex"));
  }
}
