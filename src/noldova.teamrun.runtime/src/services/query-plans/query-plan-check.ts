/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IModuleDatabase } from "@noldova/desktop.runtime";

import { FullScan } from "../../models/query-plans/full-scan.js";
import type { RecordedStatement } from "../../models/query-plans/recorded-statement.js";
import { QueryPlanResources } from "./query-plan-resources.js";

export class QueryPlanCheck {
  private readonly database: IModuleDatabase;

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  public findFullScans(statements: readonly RecordedStatement[]): readonly FullScan[] {
    return statements.filter(t => QueryPlanResources.plannedPattern.test(t.text)).flatMap(t => this.fullScansOf(t));
  }

  private fullScansOf(statement: RecordedStatement): readonly FullScan[] {
    const tables = QueryPlanCheck.largeTablesOf(statement.text);
    const scans: FullScan[] = [];
    for (const row of this.database.readAll(QueryPlanResources.formatExplain(statement.text))) {
      const step = String(row[QueryPlanResources.detailColumn]);
      const table = tables.get(QueryPlanCheck.scannedNameOf(step) ?? String.empty);
      if (!Object.isUndefined(table))
        scans.push(new FullScan(statement, table, step));
    }
    return scans;
  }

  private static scannedNameOf(step: string): string | null {
    const scan = QueryPlanResources.scanPattern.exec(step);
    if (Object.isNull(scan))
      return (QueryPlanResources.builtIndexPattern.exec(step) ?? QueryPlanResources.wholeSearchPattern.exec(step))?.[1] ?? null;
    const [, name, constraint] = scan;
    return Object.isUndefined(name) || !String.isNullOrWhitespace(constraint ?? null) ? null : name;
  }

  private static largeTablesOf(text: string): ReadonlyMap<string, string> {
    const tables = new Map<string, string>();
    for (const table of QueryPlanResources.largeTables)
      for (const [, alias] of text.matchAll(QueryPlanResources.formatNamePattern(table))) {
        tables.set(table, table);
        if (!Object.isUndefined(alias))
          tables.set(alias, table);
      }
    return tables;
  }
}
