/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ClaudeCutTask {
  public readonly line: string;
  private readonly entries: ReadonlySet<string>;

  public constructor(line: string, entries: ReadonlySet<string>) {
    this.line = line;
    this.entries = entries;
  }

  public ranAt(entryId: string): boolean {
    return this.entries.has(entryId);
  }
}
