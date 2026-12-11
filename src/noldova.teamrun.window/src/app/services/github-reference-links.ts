/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { GitRemote } from "@noldova/git.protocol";

import { Resources } from "../../resources";

export class GitHubReferenceLinks {
  public static homeOf(remote: GitRemote | null): string | null {
    const path = remote?.host === Resources.gitHubReferenceHost ? remote.path : null;
    return Object.isNull(path) || !Resources.gitHubHomePattern.test(path) ? null : path;
  }
}
