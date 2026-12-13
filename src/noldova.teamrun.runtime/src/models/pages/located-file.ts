/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LocatedFile {
  public static readonly missing: LocatedFile = new LocatedFile(null, 0, false);
  public static readonly outside: LocatedFile = new LocatedFile(null, 0, true);

  public readonly path: string | null;
  public readonly bytes: number;
  public readonly isOutside: boolean;

  private constructor(path: string | null, bytes: number, isOutside: boolean) {
    this.path = path;
    this.bytes = bytes;
    this.isOutside = isOutside;
  }

  public static at(path: string, bytes: number): LocatedFile {
    return new LocatedFile(path, bytes, false);
  }
}
