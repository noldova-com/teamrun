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
    return !Object.isNull(HeldDatabases.findIn([path]));
  }

  public static async includesAsync(path: string): Promise<boolean> {
    const file = await stat(path, { bigint: true }).catch(() => null);
    return HeldDatabases.isAmong(file, HeldDatabases.files());
  }

  public static findIn(paths: readonly string[]): string | null {
    const held = HeldDatabases.files();
    return paths.find(t => HeldDatabases.isAmong(HeldDatabases.fileAt(t), held)) ?? null;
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
