/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class UnreadPush {
  public readonly id: string;
  public readonly teammateId: string;
  public readonly host: string;
  public readonly path: string;
  public readonly remote: string;
  public readonly branch: string;
  public readonly commitId: string;
  public readonly previousCommitId: string | null;
  public readonly folder: string;

  public constructor(id: string, teammateId: string, host: string, path: string, remote: string, branch: string, commitId: string,
    previousCommitId: string | null, folder: string) {
    this.id = id;
    this.teammateId = teammateId;
    this.host = host;
    this.path = path;
    this.remote = remote;
    this.branch = branch;
    this.commitId = commitId;
    this.previousCommitId = previousCommitId;
    this.folder = folder;
  }
}
