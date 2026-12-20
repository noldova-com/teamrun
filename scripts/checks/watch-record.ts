/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WatchRecord {
  public readonly title: string;
  public readonly linesAsync: Promise<readonly string[]>;

  public constructor(title: string, linesAsync: Promise<readonly string[]>) {
    this.title = title;
    this.linesAsync = linesAsync;
  }
}
