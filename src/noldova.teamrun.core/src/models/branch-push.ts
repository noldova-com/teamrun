/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushLogEntry } from "./push-log-entry.js";
import type { PushRemote } from "./push-remote.js";

export class BranchPush {
  public readonly id: string;
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly host: string;
  public readonly path: string;
  public readonly branch: string;
  public readonly commitId: string;
  public readonly previousCommitId: string;
  public readonly gitFolder: string;
  public readonly folder: string;
  public readonly pushedAt: string;
  public readonly isHome: boolean;

  public constructor(chatId: string, teammateId: string | null, remote: PushRemote, entry: PushLogEntry, isHome: boolean) {
    this.id = JSON.stringify([teammateId, chatId, entry.gitFolder, entry.remote, entry.branch, entry.commit, entry.seconds]);
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.host = remote.host;
    this.path = remote.path;
    this.branch = entry.branch;
    this.commitId = entry.commit;
    this.previousCommitId = entry.previous;
    this.gitFolder = entry.gitFolder;
    this.folder = entry.folder;
    this.pushedAt = entry.pushedAt;
    this.isHome = isHome;
  }
}
