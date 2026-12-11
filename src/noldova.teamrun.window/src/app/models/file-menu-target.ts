/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FileMenuTarget {
  public readonly url: string;
  public readonly path: string;

  public constructor(url: string, path: string) {
    this.url = url;
    this.path = path;
  }
}
