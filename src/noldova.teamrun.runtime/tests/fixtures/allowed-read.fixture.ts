/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FullScan } from "@noldova/teamrun.runtime/development";

export class AllowedRead {
  private static readonly INDEX: RegExp = / USING (?:COVERING )?INDEX (\S+)/;

  public readonly table: string;
  public readonly statement: string;
  public readonly index: string | null;

  public constructor(table: string, statement: string, index: string | null) {
    this.table = table;
    this.statement = statement;
    this.index = index;
  }

  public static ofScan(scan: FullScan): AllowedRead {
    return new AllowedRead(scan.table, scan.statement.text, AllowedRead.INDEX.exec(scan.step)?.[1] ?? null);
  }

  public static describe(reads: readonly AllowedRead[]): string {
    return reads.map(t => `${t.table} ${t.index}: ${t.statement}`).sort().join("\n");
  }
}
