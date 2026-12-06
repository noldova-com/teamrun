/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SearchedPattern {
  public readonly pattern: string;
  public readonly paths: readonly string[];

  public constructor(pattern: string, paths: readonly string[]) {
    this.pattern = pattern;
    this.paths = paths;
  }
}
