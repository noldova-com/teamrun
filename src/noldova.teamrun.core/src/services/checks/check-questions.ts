/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { isAbsolute } from "node:path";

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";

import { CheckerFault } from "../../models/checker-fault.js";
import { CheckerReading } from "../../models/checker-reading.js";
import { JsonObjects } from "../../models/json-objects.js";
import type { WorkChange } from "../../models/work-change.js";
import { WriterAnswer } from "../../models/writer-answer.js";
import { Resources } from "../../resources.js";

export class CheckQuestions {
  public static reading(change: WorkChange, wish: string, told: string): string {
    return CheckQuestions.joined([
      Resources.workCheckReading,
      Resources.workCheckRules,
      Resources.workCheckData,
      CheckQuestions.marked(Resources.workCheckWish, wish),
      CheckQuestions.marked(Resources.workCheckTold, told),
      ...CheckQuestions.changesOf(change),
      Resources.workCheckForm
    ]);
  }

  public static confirming(writer: string, faults: readonly CheckerFault[], answer: string, change: WorkChange): string {
    return CheckQuestions.joined([
      Resources.formatWorkCheckConfirming(writer),
      CheckQuestions.marked(Resources.workCheckFaults, CheckQuestions.listOf(faults)),
      Resources.workCheckRules,
      Resources.workCheckData,
      CheckQuestions.marked(Resources.workCheckAnswer, answer),
      ...CheckQuestions.changesOf(change),
      Resources.workCheckConfirmingForm
    ]);
  }

  public static fixesShown(faults: readonly CheckerFault[]): string {
    return CheckQuestions.joined([Resources.formatWorkCheckFound(faults.length), CheckQuestions.listOf(faults)]);
  }

  public static fixesAsked(checker: string, faults: readonly CheckerFault[]): string {
    return CheckQuestions.joined([
      Resources.formatWorkCheckFixes(checker, faults.length),
      CheckQuestions.marked(Resources.workCheckNamedFaults, CheckQuestions.listOf(faults)),
      Resources.workCheckFixes,
      Resources.workCheckFixesForm
    ]);
  }

  public static sentBack(words: string, faults: readonly CheckerFault[], failed: readonly string[]): string {
    return CheckQuestions.joined([
      words.trim(),
      ...faults.length + failed.length === 0 ? [] : [Resources.workCheckSentData],
      ...faults.length === 0 ? [] : [`${Resources.workCheckOpenFaults}${Resources.lineSeparator}${CheckQuestions.fenced(CheckQuestions.listOf(faults))}`],
      ...failed.map(t => `${Resources.workCheckFailedRun}${Resources.lineSeparator}${CheckQuestions.fenced(t)}`)
    ]);
  }

  public static readReading(answer: string): CheckerReading | null {
    const blocks = [...answer.matchAll(Resources.jsonBlockPattern)].map(t => String(t[1]));
    const texts = [...blocks, CheckQuestions.bareOf(answer.replace(Resources.jsonBlockPattern, Resources.lineSeparator))];
    const [found, ...others] = texts.map(t => CheckQuestions.objectOf(t)).filter(t => !Object.isNull(t)).filter(t => Resources.workCheckFaultsField in t);
    if (Object.isUndefined(found) || others.length > 0 || [...answer.matchAll(Resources.workCheckFaultsKeyPattern)].length > 1)
      return null;
    const what = CheckQuestions.textOf(found[Resources.workCheckWhatField]);
    const faults = CheckQuestions.faultsOf(found[Resources.workCheckFaultsField]);
    const unsure = CheckQuestions.unsureOf(found[Resources.workCheckUnsureField] ?? []);
    return String.isNullOrEmpty(what) || Object.isNull(faults) || Object.isNull(unsure) ? null
      : new CheckerReading(what, CheckQuestions.textOf(found[Resources.workCheckWhyField]), faults, unsure);
  }

  public static readAnswers(answer: string): readonly WriterAnswer[] {
    return [...answer.matchAll(Resources.workCheckAnswerPattern)]
      .map(t => new WriterAnswer(Number(t[1]), String(t[2]).toLowerCase() === Resources.workCheckFixedWord, String(t[3]).trim()));
  }

  private static bareOf(text: string): string {
    const start = text.indexOf(Resources.jsonObjectStart);
    const end = text.lastIndexOf(Resources.jsonObjectEnd) + 1;
    return CheckQuestions.isInList(text.slice(0, start), text.slice(end)) ? String.empty : text.slice(start, end);
  }

  private static isInList(before: string, after: string): boolean {
    return CheckQuestions.hasOpenList(before, false) || CheckQuestions.hasOpenList(after, true)
      || CheckQuestions.hasOpenList(before.replace(Resources.jsonStringPattern, String.empty), false)
      || CheckQuestions.hasOpenList(after.replace(Resources.jsonStringPattern, String.empty), true);
  }

  private static hasOpenList(text: string, isBackwards: boolean): boolean {
    const marks = [...text.matchAll(Resources.listMarkPattern)].map(t => (t[0] === Resources.listStart) !== isBackwards);
    return (isBackwards ? marks.toReversed() : marks).reduce((depth, isOpening) => isOpening ? depth + 1 : Math.max(0, depth - 1), 0) > 0;
  }

  private static objectOf(text: string): JsonObject | null {
    try {
      return JsonReader.parse(text).toJson();
    }
    catch {
      return null;
    }
  }

  private static faultsOf(value: JsonValue | undefined): readonly CheckerFault[] | null {
    if (!Array.isArray(value))
      return null;
    const faults = value.filter(t => JsonObjects.is(t)).map(t => new CheckerFault(CheckQuestions.countOf(t[Resources.workCheckNumberField]) ?? 0,
      CheckQuestions.textOf(t[Resources.workCheckFileField]).replace(Resources.leadingFolderPattern, String.empty),
      CheckQuestions.countOf(t[Resources.workCheckLineField]), CheckQuestions.textOf(t[Resources.workCheckFaultField])));
    return faults.length < value.length || faults.some(t => String.isNullOrEmpty(t.text)) ? null : faults;
  }

  private static unsureOf(value: JsonValue): readonly string[] | null {
    if (!Array.isArray(value) || !value.every(t => Object.isString(t)))
      return null;
    return value.map(t => CheckQuestions.textOf(t)).filter(t => !String.isNullOrEmpty(t));
  }

  private static textOf(value: JsonValue | undefined): string {
    return Object.isString(value) ? value.replace(Resources.whitespacePattern, Resources.space).trim() : String.empty;
  }

  private static countOf(value: JsonValue | undefined): number | null {
    const count = Object.isString(value) ? Number(value) : value;
    return Object.isNumber(count) && Number.isSafeInteger(count) && count > 0 ? count : null;
  }

  private static listOf(faults: readonly CheckerFault[]): string {
    return faults.map(t => Resources.formatWorkCheckFault(t.number, t.file, t.line, t.text)).join(Resources.lineSeparator);
  }

  private static changesOf(change: WorkChange): readonly string[] {
    const patch = change.changes.filter(t => !change.left.includes(t.path)).map(t => Resources.formatWorkCheckFile(t.path, t.kind, String(t.diff)));
    const inside = change.left.filter(t => !isAbsolute(t));
    const outside = change.left.length - inside.length;
    const named = inside.slice(0, Resources.maximumNamedLeftFiles);
    const names = named.map(t => JSON.stringify(t)).join(Resources.lineSeparator);
    return [
      CheckQuestions.marked(Resources.workCheckChanges, CheckQuestions.joined(patch)),
      ...named.length === 0 ? [] : [Resources.workCheckLeft, CheckQuestions.marked(Resources.workCheckLeftNames, names)],
      ...named.length === inside.length ? [] : [Resources.formatWorkCheckMoreLeft(inside.length - named.length)],
      ...outside === 0 ? [] : [Resources.formatWorkCheckOutside(outside)],
      ...change.isComplete ? [] : [Resources.workCheckIncomplete]
    ];
  }

  private static marked(title: string, text: string): string {
    const kept = text.trim().slice(0, Resources.maximumCheckedLength + Resources.maximumCheckedFileLength);
    const line = Resources.workCheckMark.repeat(CheckQuestions.longestRun(kept, Resources.workCheckMarkPattern) + 1);
    return [`${title}:`, line, kept, line, ...kept.length < text.trim().length ? [Resources.workCheckShortened] : []].join(Resources.lineSeparator);
  }

  private static fenced(text: string): string {
    const fence = Resources.codeFenceMark.repeat(CheckQuestions.longestRun(text, Resources.codeFenceMarkPattern) + 1);
    return [fence, text.trim(), fence].join(Resources.lineSeparator);
  }

  private static longestRun(text: string, pattern: RegExp): number {
    return [...text.matchAll(pattern)].reduce((most, t) => Math.max(most, t[0].length), 3);
  }

  private static joined(parts: readonly string[]): string {
    return parts.filter(t => !String.isNullOrEmpty(t)).join(Resources.workCheckPartSeparator);
  }
}
