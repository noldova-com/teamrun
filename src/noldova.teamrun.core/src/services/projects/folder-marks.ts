/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FolderMarks {
  private readonly missing: Set<string> = new Set();
  private readonly kept: Map<string, number> = new Map();

  public has(key: string): boolean {
    return this.missing.has(key);
  }

  public record(key: string, check: number, missing: boolean): boolean {
    if ((this.kept.get(key) ?? 0) >= check)
      return false;

    this.kept.set(key, check);
    if (this.missing.has(key) === missing)
      return false;

    if (missing)
      this.missing.add(key);
    else
      this.missing.delete(key);

    return true;
  }

  public forget(key: string, check: number): void {
    this.missing.delete(key);
    this.kept.set(key, check);
  }
}
