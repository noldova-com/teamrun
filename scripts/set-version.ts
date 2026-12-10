/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import type { Writable } from "node:stream";

import { ChangeEntry } from "./packages/change-entry.ts";
import { SetVersionException } from "./packages/set-version.exception.ts";
import { VersionSetter } from "./packages/version-setter.ts";

export class SetVersion {
  private static readonly USAGE: string = "Usage: npm run set-version -- <major.minor.patch> [<released commit>]\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly FAILURE_EXIT_CODE: number = 1;
  private static readonly COMMIT_PATTERN: RegExp = /^[0-9a-f]{40}$/;

  private readonly root: string;
  private readonly output: Writable;
  private readonly listCommitFiles: (commit: string, folder: string) => readonly string[];

  public constructor(root: string, output: Writable, listCommitFiles: (commit: string, folder: string) => readonly string[]) {
    this.root = root;
    this.output = output;
    this.listCommitFiles = listCommitFiles;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const [version, commit, ...rest] = args;
    if (version === undefined || rest.length > 0 || (commit !== undefined && !SetVersion.COMMIT_PATTERN.test(commit))) {
      this.output.write(SetVersion.USAGE);
      return SetVersion.USAGE_EXIT_CODE;
    }
    try {
      const released = commit === undefined ? null : new Set(this.listCommitFiles(commit, ChangeEntry.FOLDER));
      const previous = await new VersionSetter(this.root).setAsync(version, released);
      this.output.write(commit === undefined
        ? `Set the version from ${previous} to ${version}, and moved the entries under ${ChangeEntry.FOLDER}/ into its section of the changelog.\n`
        : `Set the version from ${previous} to ${version}, and moved the entries under ${ChangeEntry.FOLDER}/ that ${commit} released into its section of the changelog.\n`);
      return 0;
    }
    catch (error) {
      if (!(error instanceof SetVersionException))
        throw error;
      this.output.write(`${error.message}\n`);
      return SetVersion.FAILURE_EXIT_CODE;
    }
  }
}

if (import.meta.main) {
  const root = process.cwd();
  const listCommitFiles = (commit: string, folder: string): readonly string[] => {
    try {
      return execFileSync("git", ["ls-tree", "--name-only", commit, `${folder}/`], { cwd: root, encoding: "utf8" }).split("\n").filter(t => t.length > 0)
        .map(t => t.slice(t.lastIndexOf("/") + 1));
    }
    catch (error) {
      throw new SetVersionException(`${folder}/ at ${commit} can't be listed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  process.exitCode = await new SetVersion(root, process.stdout, listCommitFiles).runAsync(process.argv.slice(2));
}
