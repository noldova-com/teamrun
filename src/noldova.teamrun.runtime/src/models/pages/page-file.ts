/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PageFile {
  public readonly path: string;
  public readonly html: string;

  public constructor(path: string, html: string) {
    this.path = path;
    this.html = html;
  }
}
