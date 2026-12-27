/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export class PushedClone {
  public static readonly commit: string = "abcdef0123";
  public static readonly none: string = "0000000000";

  public readonly path: string;

  public constructor(path: string) {
    this.path = path;
    mkdirSync(join(path, ".git", "refs", "remotes", "origin"), { recursive: true });
    writeFileSync(join(path, ".git", "refs", "remotes", "origin", "HEAD"), "ref: refs/remotes/origin/main\n");
  }

  public forgetDefaultBranch(origin: string): void {
    unlinkSync(join(this.path, ".git", "refs", "remotes", "origin", "HEAD"));
    mkdirSync(join(this.path, ".git", "logs"), { recursive: true });
    writeFileSync(join(this.path, ".git", "logs", "HEAD"), `0000000000 abcdef0123 Somebody <somebody@example.com> 1765000000 +0000\t${origin}\n`);
  }

  public cutLog(branch: string, at: string): void {
    const file = join(this.path, ".git", "logs", "refs", "remotes", "origin", branch);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `abcdef0123 abcdef4567 Somebody <somebody@example.com> ${Math.floor(Date.parse(at) / 1000)} +0000\tupdate by push\n`);
  }

  public push(branch: string, at: string, commit: string = PushedClone.commit, event: string = "update by push"): void {
    const file = join(this.path, ".git", "logs", "refs", "remotes", "origin", ...branch.split("/"));
    mkdirSync(dirname(file), { recursive: true });
    const before = existsSync(file) ? readFileSync(file, "utf8").trimEnd().split("\n").at(-1)?.split(" ")[1] : PushedClone.none;
    appendFileSync(file, `${before} ${commit} Somebody <somebody@example.com> ${Math.floor(Date.parse(at) / 1000)} +0000\t${event}\n`);
  }
}
