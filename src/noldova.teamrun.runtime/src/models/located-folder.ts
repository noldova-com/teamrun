/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LocatedFolder {
  public readonly path: string;
  public readonly locateAsync: (() => Promise<string>) | null;

  public constructor(path: string, locateAsync: (() => Promise<string>) | null = null) {
    this.path = path;
    this.locateAsync = locateAsync;
  }
}
