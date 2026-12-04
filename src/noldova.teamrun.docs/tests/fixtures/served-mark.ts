/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ServedMark {
  public readonly href: string;
  public readonly packagedFile: string;

  public constructor(href: string, packagedFile: string) {
    this.href = href;
    this.packagedFile = packagedFile;
  }
}
