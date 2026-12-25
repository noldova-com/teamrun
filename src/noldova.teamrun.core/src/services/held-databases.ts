/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type BigIntStats, statSync } from "node:fs";
import { stat } from "node:fs/promises";

import "@noldova/context.core";

import { HeldDatabaseException } from "../exceptions/held-database.exception.js";
import { Resources } from "../resources.js";

export class HeldDatabases implements Disposable {
  private static readonly all: Set<HeldDatabases> = new Set();

  private readonly list: () => readonly string[];

  public constructor(list: () => readonly string[]) {
    this.list = list;
    HeldDatabases.all.add(this);
  }

  public [Symbol.dispose](): void {
    HeldDatabases.all.delete(this);
  }

  public static includes(path: string): boolean {
    return HeldDatabases.isAmong(HeldDatabases.fileAt(path), HeldDatabases.files());
  }

  public static async includesAsync(path: string): Promise<boolean> {
    return !Object.isNull(await HeldDatabases.findInAsync([path]));
  }

  public static async findInAsync(paths: readonly string[]): Promise<string | null> {
    const held = HeldDatabases.files();
    for (const path of paths)
      if (HeldDatabases.isAmong(await stat(path, { bigint: true }).catch(() => null), held))
        return path;
    return null;
  }

  public static refuse(path: string): void {
    if (HeldDatabases.includes(path))
      throw new HeldDatabaseException();
  }

  private static files(): readonly (BigIntStats | undefined)[] {
    return [...HeldDatabases.all].flatMap(t => t.list())
      .flatMap(t => Resources.databaseFileSuffixes.map(u => statSync(t + u, { bigint: true, throwIfNoEntry: false })));
  }

  private static isAmong(file: BigIntStats | null, held: readonly (BigIntStats | undefined)[]): boolean {
    return !Object.isNull(file) && held.some(t => t?.dev === file.dev && t.ino === file.ino);
  }

  private static fileAt(path: string): BigIntStats | null {
    try {
      return statSync(path, { bigint: true });
    }
    catch {
      return null;
    }
  }
}
