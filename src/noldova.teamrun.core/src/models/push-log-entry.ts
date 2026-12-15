/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PushLogEntry {
  public readonly gitFolder: string;
  public readonly folder: string;
  public readonly remote: string;
  public readonly branch: string;
  public readonly commit: string;
  public readonly seconds: number;
  public readonly isStart: boolean;

  public constructor(gitFolder: string, folder: string, remote: string, branch: string, commit: string, seconds: number, isStart: boolean = false) {
    this.gitFolder = gitFolder;
    this.folder = folder;
    this.remote = remote;
    this.branch = branch;
    this.commit = commit;
    this.seconds = seconds;
    this.isStart = isStart;
  }

  public get pushedAt(): string {
    return new Date(this.seconds * 1000).toISOString();
  }
}
