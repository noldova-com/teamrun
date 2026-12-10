/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The repository a GitHub account is asked for: its host and path, and the folder of its checkout, whose remote names the account Git already uses there.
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
