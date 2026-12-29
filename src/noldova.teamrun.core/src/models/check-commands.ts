/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
export class CheckCommands {
  public readonly build: string | null;
  public readonly test: string | null;
  public readonly key: string;

  public constructor(build: string | null, test: string | null, key: string) {
    this.build = build;
    this.test = test;
    this.key = key;
  }

  public get all(): readonly string[] {
    return [this.build, this.test].filter(t => t !== null);
  }
}
