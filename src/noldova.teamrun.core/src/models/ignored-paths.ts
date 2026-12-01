/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class IgnoredPaths {
  public static readonly unchecked: IgnoredPaths = new IgnoredPaths(new Set<string>(), false);

  public readonly paths: ReadonlySet<string>;
  public readonly isChecked: boolean;

  private constructor(paths: ReadonlySet<string>, isChecked: boolean) {
    this.paths = paths;
    this.isChecked = isChecked;
  }

  public static checked(paths: ReadonlySet<string>): IgnoredPaths {
    return new IgnoredPaths(paths, true);
  }
}
