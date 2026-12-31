/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { MessageAttachment } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { HandoverEnds } from "./handover-ends.js";
import { HandoverHistory } from "./handover-history.js";
import { HandoverOrder } from "./handover-order.js";
import type { HandoverRange } from "./handover-range.js";
import type { HandoverSummary } from "./handover-summary.js";
import type { HandoverTurn } from "./handover-turn.js";
import type { LeftOutTurns } from "./left-out-turns.js";
import { OpenTurn } from "./open-turn.js";

export class Handover {
  private static readonly separatorBytes: number = Buffer.byteLength(Resources.transcriptSeparator, Resources.utf8Encoding);

  public static budgetOf(windowTokens: number | null, reserved: readonly string[], attachments: readonly MessageAttachment[],
    maximumBytes: number = Number.MAX_SAFE_INTEGER): number {
    const window = windowTokens ?? Resources.handoverDefaultWindowTokens;
    const room = Math.max(Resources.handoverProviderRoomTokens, Math.floor(window / Resources.handoverProviderRoomShare));
    const files = attachments.reduce((sum, t) => sum + (t.isImage ? Resources.handoverImageTokens : Resources.handoverFileTokens), 0);
    return Math.min(maximumBytes, (window - room - files) * Resources.handoverBytesPerToken) - reserved.reduce((sum, t) => sum + Handover.bytesOf(t), 0);
  }

  public static build(chatId: string, turns: readonly HandoverTurn[], budget: number, summary: HandoverSummary | null = null): string | null {
    return Handover.choose(chatId, turns, budget, summary)?.text ?? null;
  }

  public static choose(chatId: string, turns: readonly HandoverTurn[], budget: number, summary: HandoverSummary | null = null,
    edits: ReadonlyMap<string, string> = Resources.noInstructionEdits): HandoverHistory | null {
    const order = new HandoverOrder(turns);
    const open = Handover.openOf(turns, summary);
    const whole = Handover.summaryTextOf(summary, edits);
    const all = new Set(open.map(t => t.index));
    if (Handover.totalOf(chatId, turns, summary, edits) <= budget)
      return new HandoverHistory(Handover.compose(chatId, turns, order, all, whole, edits), all, Handover.coveredOf(turns, all, whole.length === 0 ? null : summary));
    const kept = new Set<number>();
    const shortened = new Map<number, string>();
    if (Handover.leastOf(chatId, turns, edits) > budget)
      return null;
    const [first, ...rest] = open;
    let used = 0;
    let left = order.leaveAllOut();
    const withFirst = Object.isUndefined(first) ? null : left.without(first.index);
    if (!Object.isUndefined(first) && !Object.isNull(withFirst) && Handover.fits(chatId, withFirst, first.size, budget, edits)) {
      left = withFirst;
      kept.add(first.index);
      used += first.size;
    }
    const line = Handover.sizeOf(used, Handover.lineOf(chatId, left, edits)) - used;
    const taken = whole.length === 0 ? String.empty : Handover.cutTo(whole, budget - used - line - Handover.separatorBytes, edits);
    used += taken.length === 0 ? 0 : Handover.bytesOf(taken) + Handover.separatorBytes;
    for (const turn of rest.reverse()) {
      const without = left.without(turn.index);
      if (Handover.fits(chatId, without, used + turn.size, budget, edits)) {
        left = without;
        kept.add(turn.index);
        used += turn.size;
        continue;
      }
      const short = turns[turn.index]?.short ?? null;
      if (Object.isNull(short))
        break;
      const size = Handover.bytesOf(short + Resources.transcriptSeparator);
      if (!Handover.fits(chatId, without, used + size, budget, edits))
        break;
      left = without;
      kept.add(turn.index);
      shortened.set(turn.index, short);
      used += size;
    }
    return new HandoverHistory(Handover.compose(chatId, turns, order, kept, taken, edits, shortened), kept,
      Handover.coveredOf(turns, kept, taken.length === 0 ? null : summary), new Set(shortened.keys()));
  }

  public static carriedOf(turns: readonly HandoverTurn[], kept: ReadonlySet<number>, first: string | null, summary: HandoverSummary | null = null,
    covered: ReadonlySet<number> = new Set<number>(), shortened: ReadonlySet<number> = new Set<number>()): string[] {
    const order = new HandoverOrder(turns);
    if (kept.size === turns.length && shortened.size === 0)
      return turns.length === 0 ? [] : [Handover.wholeOf(turns, order, () => true)];
    const line = Handover.summaryLineOf(order, covered, summary);
    const told = (index: number): boolean => kept.has(index) || (line.length > 0 && covered.has(index));
    const isWhole = (index: number): boolean => index > 0 && kept.has(index) && !shortened.has(index);
    const whole = turns.some((_, index) => isWhole(index)) ? [Handover.wholeOf(turns, order, isWhole)] : [];
    const short = shortened.size === 0 ? [] : [Resources.formatHandoverCarriedShort(order.rangesOf(index => shortened.has(index)))];
    const leftOut = order.rangesOf(index => !told(index));
    return [...kept.has(0) ? [Resources.formatHandoverCarriedFirst(first)] : [], ...line, ...whole, ...short,
      ...leftOut.length === 0 ? [] : [Resources.formatHandoverCarriedLeftOut(leftOut)]];
  }

  public static isLong(result: string): boolean {
    return Handover.bytesOf(result) > Resources.handoverResultBytes;
  }

  public static cut(result: string, sequence: number, edits: ReadonlyMap<string, string> = Resources.noInstructionEdits): string {
    if (!Handover.isLong(result))
      return result;
    const size = Handover.bytesOf(result);
    const ends = Handover.endsOf(result, Resources.handoverResultBytes / 2);
    const left = size - Handover.bytesOf(ends.start) - Handover.bytesOf(ends.end);
    return [ends.start, Resources.formatHandoverCut(left, sequence, edits), ends.end].join(Resources.lineSeparator);
  }

  public static endingOf(result: string): string {
    const text = result.trimEnd();
    const line = text.slice(text.lastIndexOf(Resources.lineSeparator) + 1);
    return Handover.bytesOf(line) <= Resources.handoverEndingBytes ? line
      : Resources.ellipsis + Handover.endsOf(line, Resources.handoverEndingBytes).end;
  }

  public static leastOf(chatId: string, turns: readonly HandoverTurn[], edits: ReadonlyMap<string, string>): number {
    return Handover.bytesOf(Handover.leftOutOf(chatId, new HandoverOrder(turns), new Set<number>(), edits));
  }

  public static totalOf(chatId: string, turns: readonly HandoverTurn[], summary: HandoverSummary | null, edits: ReadonlyMap<string, string>): number {
    const open = Handover.openOf(turns, summary);
    const whole = Handover.summaryTextOf(summary, edits);
    const total = open.reduce((sum, t) => sum + t.size, whole.length === 0 ? 0 : Handover.bytesOf(whole) + Handover.separatorBytes);
    return Handover.sizeOf(total, Handover.leftOutOf(chatId, new HandoverOrder(turns), new Set(open.map(t => t.index)), edits));
  }

  public static bytesOf(text: string): number {
    return Buffer.byteLength(text, Resources.utf8Encoding);
  }

  private static openOf(turns: readonly HandoverTurn[], summary: HandoverSummary | null): readonly OpenTurn[] {
    return turns.flatMap((turn, index) => index === 0 || Object.isNull(summary) || turn.sequence > summary.through
      ? [new OpenTurn(index, Handover.bytesOf(turn.text + Resources.transcriptSeparator))] : []);
  }

  private static summaryTextOf(summary: HandoverSummary | null, edits: ReadonlyMap<string, string>): string {
    return Object.isNull(summary) ? String.empty : Resources.formatHandoverSummary(summary.text, edits);
  }

  private static fits(chatId: string, left: LeftOutTurns, used: number, budget: number, edits: ReadonlyMap<string, string>): boolean {
    return Handover.sizeOf(used, Handover.lineOf(chatId, left, edits)) <= budget;
  }

  private static compose(chatId: string, turns: readonly HandoverTurn[], order: HandoverOrder, kept: ReadonlySet<number>, summary: string,
    edits: ReadonlyMap<string, string>, shortened: ReadonlyMap<number, string> = new Map<number, string>()): string {
    const texts = turns.flatMap((turn, index) => kept.has(index) ? [shortened.get(index) ?? turn.text] : []);
    const at = kept.has(0) ? 1 : 0;
    const line = Handover.leftOutOf(chatId, order, kept, edits);
    return [...texts.slice(0, at), ...summary.length === 0 ? [] : [summary], ...texts.slice(at), ...line.length === 0 ? [] : [line]]
      .join(Resources.transcriptSeparator);
  }

  private static cutTo(text: string, bytes: number, edits: ReadonlyMap<string, string>): string {
    const size = Handover.bytesOf(text);
    if (size <= bytes)
      return text;
    const marker = Resources.formatHandoverSummaryCut(size, edits);
    const half = Math.floor((bytes - Handover.bytesOf(marker) - 2 * Handover.bytesOf(Resources.lineSeparator)) / 2);
    if (half <= 0)
      return String.empty;
    const ends = Handover.endsOf(text, half);
    return [ends.start, Resources.formatHandoverSummaryCut(size - Handover.bytesOf(ends.start) - Handover.bytesOf(ends.end), edits), ends.end].join(Resources.lineSeparator);
  }

  private static endsOf(text: string, half: number): HandoverEnds {
    const first = [...text.slice(0, half)];
    const last = [...text.slice(Math.max(0, text.length - half))];
    const start = first.slice(0, Handover.countOf(first, half)).join(String.empty);
    const end = last.slice(last.length - Handover.countOf(last.toReversed(), half)).join(String.empty);
    return new HandoverEnds(start, end);
  }

  private static sizeOf(used: number, line: string): number {
    return line.length > 0 ? used + Handover.bytesOf(line) : Math.max(0, used - Handover.bytesOf(Resources.transcriptSeparator));
  }

  private static countOf(characters: readonly string[], bytes: number): number {
    let taken = 0;
    let count = 0;
    for (const character of characters) {
      taken += Handover.bytesOf(character);
      if (taken > bytes)
        break;
      count++;
    }
    return count;
  }

  private static summaryLineOf(order: HandoverOrder, covered: ReadonlySet<number>, summary: HandoverSummary | null): string[] {
    const bounds = order.rangesOf(index => covered.has(index)).flatMap(t => [t.from, t.to]);
    return Object.isNull(summary) || Object.isNull(summary.author) || bounds.length === 0 ? []
      : [Resources.formatHandoverCarriedSummary(summary.author, summary.isCompaction, Math.min(...bounds), Math.max(...bounds))];
  }

  private static coveredOf(turns: readonly HandoverTurn[], kept: ReadonlySet<number>, summary: HandoverSummary | null): ReadonlySet<number> {
    return new Set(Object.isNull(summary) || Object.isNull(summary.author) ? []
      : turns.flatMap((turn, index) => !kept.has(index) && turn.sequence <= summary.through ? [index] : []));
  }

  private static leftOutOf(chatId: string, order: HandoverOrder, kept: ReadonlySet<number>, edits: ReadonlyMap<string, string>): string {
    return Handover.textOf(chatId, order.rangesOf(index => !kept.has(index)), edits);
  }

  private static lineOf(chatId: string, left: LeftOutTurns, edits: ReadonlyMap<string, string>): string {
    return Handover.textOf(chatId, left.ranges, edits);
  }

  private static textOf(chatId: string, ranges: readonly HandoverRange[], edits: ReadonlyMap<string, string>): string {
    const names = ranges.map(t => t.from === t.to ? `${t.from}` : Resources.formatHandoverRange(t.from, t.to));
    return names.length === 0 ? String.empty : Resources.formatHandoverLeftOut(names, chatId, edits);
  }

  private static wholeOf(turns: readonly HandoverTurn[], order: HandoverOrder, carried: (index: number) => boolean): string {
    const chosen = turns.filter((_, index) => carried(index));
    return Resources.formatHandoverCarriedWhole(order.rangesOf(carried), chosen.some(t => t.tools), chosen.filter(t => t.cut).map(t => t.sequence));
  }
}
