/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PushLogFile {
  public readonly remote: string;
  public readonly branch: string;
  public readonly path: string;
  public readonly writtenAt: number;
  public readonly size: number;
  public readonly identity: string;

  public constructor(remote: string, branch: string, path: string, writtenAt: number, size: number, identity: string) {
    this.remote = remote;
    this.branch = branch;
    this.path = path;
    this.writtenAt = writtenAt;
    this.size = size;
    this.identity = identity;
  }

  public isSameAs(other: PushLogFile): boolean {
    return this.writtenAt === other.writtenAt && this.size === other.size && this.identity === other.identity;
  }
}
