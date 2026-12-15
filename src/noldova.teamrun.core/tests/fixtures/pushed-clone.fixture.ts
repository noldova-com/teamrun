/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export class PushedClone {
  public readonly path: string;

  public constructor(path: string) {
    this.path = path;
    mkdirSync(join(path, ".git", "refs", "remotes", "origin"), { recursive: true });
    writeFileSync(join(path, ".git", "refs", "remotes", "origin", "HEAD"), "ref: refs/remotes/origin/main\n");
  }

  public push(branch: string, at: string, commit: string = "abcdef0123", event: string = "update by push"): void {
    const file = join(this.path, ".git", "logs", "refs", "remotes", "origin", ...branch.split("/"));
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `0000000000 ${commit} Somebody <somebody@example.com> ${Math.floor(Date.parse(at) / 1000)} +0000\t${event}\n`);
  }
}
