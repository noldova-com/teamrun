/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import type { AnswerLineRow } from "./answer-line-row";

export class AnswerLineGroup {
  public readonly key: string;
  public readonly rows: readonly AnswerLineRow[];
  public readonly label: string | null;
  public readonly folder: string | null;

  public constructor(first: AnswerLineRow, others: readonly AnswerLineRow[]) {
    const rows = [first, ...others];
    const folder = first.answered?.folder ?? null;
    this.key = first.approval.id;
    this.rows = rows;
    this.label = others.length === 0 ? null : AnswerLineGroup.labelOf(rows);
    this.folder = !Object.isNull(this.label) && rows.every(t => t.answered?.folder === folder) ? folder : null;
  }

  public get isFolded(): boolean {
    return !Object.isNull(this.label);
  }

  public holds(approvalId: string | null): boolean {
    return this.rows.some(t => t.approval.id === approvalId);
  }

  public static of(rows: readonly AnswerLineRow[], standsAlone: (row: AnswerLineRow) => boolean): readonly AnswerLineGroup[] {
    const groups: AnswerLineGroup[] = [];
    let first: AnswerLineRow | null = null;
    let others: AnswerLineRow[] = [];
    for (const row of rows) {
      const isAlone = Object.isNull(row.answered) || row.isQuestion || standsAlone(row);
      if (!isAlone && !Object.isNull(first)) {
        others.push(row);
        continue;
      }
      if (!Object.isNull(first))
        groups.push(new AnswerLineGroup(first, others));
      first = isAlone ? null : row;
      others = [];
      if (isAlone)
        groups.push(new AnswerLineGroup(row, []));
    }
    return Object.isNull(first) ? groups : [...groups, new AnswerLineGroup(first, others)];
  }

  private static labelOf(rows: readonly AnswerLineRow[]): string {
    const kinds = new Set(rows.map(t => t.approval.kind));
    const [kind] = kinds;
    const noun = kinds.size > 1 || Object.isUndefined(kind) ? Resources.answeredRequests : Resources.answeredNouns[kind];
    const counts = new Map<string, number>();
    for (const { answered } of rows)
      if (!Object.isNull(answered))
        counts.set(answered.outcome, (counts.get(answered.outcome) ?? 0) + 1);
    return Resources.formatAnsweredRun(rows.length, noun, counts);
  }
}
