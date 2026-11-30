/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CdkPackage {
  public readonly folder: string;
  public readonly version: string;
  public readonly dependencies: Readonly<Record<string, string>>;

  public constructor(folder: string, version: string, dependencies: Readonly<Record<string, string>>) {
    this.folder = folder;
    this.version = version;
    this.dependencies = dependencies;
  }
}
