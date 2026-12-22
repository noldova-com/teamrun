/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class QueryPlanResources {
  public static readonly largeTables: readonly string[] =
    ["messages", "messageFacts", "messageText", "__changes", "approvals", "backgroundTasks", "chatWakes", "pages", "pageVersions", "runOutputs"];
  public static readonly plannedPattern: RegExp = /^\s*(?:SELECT|INSERT|REPLACE|UPDATE|DELETE|WITH)\b/iu;
  public static readonly scanPattern: RegExp = /^SCAN (\S+)(?: VIRTUAL TABLE INDEX \d+:(.*))?/u;
  public static readonly builtIndexPattern: RegExp = /^SEARCH (\S+) USING AUTOMATIC /u;
  public static readonly wholeSearchPattern: RegExp = /^SEARCH (\S+)(?: USING INTEGER PRIMARY KEY \(rowid[<>]\?\))?(?: LEFT-JOIN)?$/u;
  public static readonly detailColumn: string = "detail";

  public static formatExplain(statement: string): string {
    return `EXPLAIN QUERY PLAN ${statement}`;
  }

  public static formatNamePattern(table: string): RegExp {
    return new RegExp(`(?<![\\w.])"?${table}"?(?:\\s+(?:AS\\s+)?"?(\\w+)"?)?`, "giu");
  }
}
