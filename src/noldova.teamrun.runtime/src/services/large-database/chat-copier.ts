/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IModuleDatabase } from "@noldova/desktop.runtime";

import { RowRange } from "../../models/large-database/row-range.js";
import type { TemplateChat } from "../../models/large-database/template-chat.js";
import { LargeDatabaseResources } from "./large-database-resources.js";

export class ChatCopier {
  private readonly database: IModuleDatabase;
  private readonly day: string;
  private readonly statements: ReadonlyMap<string, string>;
  private readonly searchStatement: string =
    LargeDatabaseResources.formatCopy(LargeDatabaseResources.searchTable, LargeDatabaseResources.searchColumns, LargeDatabaseResources.copiedSearchText);
  private copied: number = 0;

  public constructor(database: IModuleDatabase, day: string) {
    this.database = database;
    this.day = day;
    this.statements = new Map(LargeDatabaseResources.copiedTables.map(t => [t, this.copyOf(t)]));
  }

  public get copies(): number {
    return this.copied;
  }

  public get size(): number {
    return Number(this.database.read(LargeDatabaseResources.selectSize)?.[LargeDatabaseResources.sizeColumn]);
  }

  public lastRows(): ReadonlyMap<string, number> {
    return new Map(LargeDatabaseResources.copiedTables.map(t => [t, this.lastRowOf(t)]));
  }

  public rangesSince(earlier: ReadonlyMap<string, number>): ReadonlyMap<string, RowRange> {
    return new Map([...earlier].map(([table, last]) => [table, new RowRange(last, this.lastRowOf(table))]));
  }

  public copyRound(round: number, templates: readonly TemplateChat[]): void {
    this.database.transaction(() => {
      for (const template of templates.filter(t => round % t.interval === 0))
        this.copy(template);
    });
  }

  private lastRowOf(table: string): number {
    return Number(this.database.read(LargeDatabaseResources.formatLastRow(table))?.[LargeDatabaseResources.lastColumn]);
  }

  private copy(template: TemplateChat): void {
    this.copied++;
    const newDay = new Date(Date.parse(this.day) - this.copied % LargeDatabaseResources.days * LargeDatabaseResources.millisecondsPerDay)
      .toISOString().slice(0, LargeDatabaseResources.dayLength);
    const names = [template.chatMark, LargeDatabaseResources.formatMark(this.copied * 2), template.pageMark, LargeDatabaseResources.formatMark(this.copied * 2 + 1), this.day, newDay];
    const earlier = this.lastRowOf(LargeDatabaseResources.messagesTable);
    for (const [table, statement] of this.statements) {
      const range = template.ranges.get(table);
      if (!Object.isUndefined(range))
        this.database.run(statement, ...names, range.after, range.last);
    }
    const written = template.ranges.get(LargeDatabaseResources.messagesTable);
    if (!Object.isUndefined(written))
      this.database.run(this.searchStatement, earlier - written.after, ...names, written.after, written.last);
  }

  private copyOf(table: string): string {
    const columns: string[] = [];
    const values: string[] = [];
    for (const column of this.database.readAll(LargeDatabaseResources.selectColumns, table)) {
      const name = String(column[LargeDatabaseResources.nameColumn]);
      const type = column[LargeDatabaseResources.typeColumn];
      if (type === LargeDatabaseResources.integerType && column[LargeDatabaseResources.keyColumn] === 1)
        continue;
      columns.push(LargeDatabaseResources.formatCopiedColumn(name));
      values.push(type === LargeDatabaseResources.textType ? LargeDatabaseResources.formatCopiedText(name) : LargeDatabaseResources.formatCopiedValue(name));
    }
    return LargeDatabaseResources.formatCopy(table, columns.join(LargeDatabaseResources.columnSeparator), values.join(LargeDatabaseResources.columnSeparator));
  }
}
