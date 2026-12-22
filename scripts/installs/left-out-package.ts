/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LeftOutPackage {
  private static readonly FOLDER: string = "node_modules/";

  public readonly location: string;
  public readonly version: string;
  public readonly source: string;

  public constructor(location: string, version: string, source: string) {
    this.location = location;
    this.version = version;
    this.source = source;
  }

  public toString(): string {
    return `${this.location.slice(this.location.lastIndexOf(LeftOutPackage.FOLDER) + LeftOutPackage.FOLDER.length)}@${this.version}`;
  }

  public isNamedIn(line: string): boolean {
    return line.includes(this.source) || line.replaceAll("\\", "/").endsWith(`/${this.location}`);
  }
}
