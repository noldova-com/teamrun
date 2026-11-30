/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ShippedVersion {
  public readonly file: string;
  public readonly name: string;
  public readonly version: string;
  public readonly folder: string;
  public readonly section: string;

  public constructor(file: string, name: string, version: string, folder: string, section: string) {
    this.file = file;
    this.name = name;
    this.version = version;
    this.folder = folder;
    this.section = section;
  }
}
