/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GitHubRepositoryQuery {
  public readonly host: string;
  public readonly path: string;
  public readonly folder: string;

  public constructor(host: string, path: string, folder: string) {
    this.host = host;
    this.path = path;
    this.folder = folder;
  }
}
