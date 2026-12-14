/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FullScan } from "@noldova/teamrun.runtime/development";

export class AllowedRead {
  public readonly table: string;
  public readonly statement: string;

  public constructor(table: string, statement: string) {
    this.table = table;
    this.statement = statement;
  }

  public static ofScan(scan: FullScan): AllowedRead {
    return new AllowedRead(scan.table, scan.statement.text);
  }

  public static describe(reads: readonly AllowedRead[]): string {
    return reads.map(t => `${t.table}: ${t.statement}`).sort().join("\n");
  }
}
