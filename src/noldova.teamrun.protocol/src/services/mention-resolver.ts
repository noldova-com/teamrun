/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { TeammateMention } from "../models/teammate-mention.js";
import { MentionSpan } from "../models/mention-span.js";
import { MentionToken } from "../models/mention-token.js";
import { Resources } from "../resources.js";
import { LineCursor } from "./line-cursor.js";
import { TeammateName } from "./teammate-name.js";

export class MentionResolver {
  public static resolve(text: string, available: readonly TeammateMention[]): readonly TeammateMention[] {
    return MentionResolver.unique(MentionResolver.find(text, available));
  }

  public static resolveTeammateText(text: string, available: readonly TeammateMention[]): readonly TeammateMention[] {
    return MentionResolver.unique(MentionResolver.findIn(text, available, true));
  }

  public static resolveAddressed(text: string, available: readonly TeammateMention[]): readonly TeammateMention[] {
    return MentionResolver.unique(MentionResolver.findAddressed(text, available));
  }

  public static findAddressed(text: string, available: readonly TeammateMention[]): readonly MentionSpan[] {
    const addressed: MentionSpan[] = [];
    const lines = new LineCursor(text);
    for (const span of MentionResolver.findIn(text, available, true)) {
      const lineStart = lines.startOf(span.start);
      const previous = addressed.at(-1);
      const joined = !Object.isUndefined(previous) && previous.start >= lineStart
        && Resources.mentionAddressJoinPattern.test(text.slice(previous.end, span.start));
      if (joined || Resources.mentionAddressLeadPattern.test(text.slice(lineStart, span.start)))
        addressed.push(span);
    }
    return addressed;
  }

  public static find(text: string, available: readonly TeammateMention[]): readonly MentionSpan[] {
    return MentionResolver.findIn(text, available, false);
  }

  public static isQuoted(text: string, position: number): boolean {
    const quotedLine = new RegExp(Resources.mentionQuotedLinePattern.source, Resources.mentionQuotedLinePattern.flags);
    quotedLine.lastIndex = text.slice(0, position).lastIndexOf(Resources.lineSeparator) + 1;
    return quotedLine.test(text);
  }

  public static rewrite(text: string, nameOf: (token: MentionToken) => string): string {
    if (!text.includes(Resources.mentionTokenOpen))
      return text;
    let result = String.empty;
    let last = 0;
    const stops = new RegExp(Resources.mentionTokenStopPattern.source, Resources.mentionTokenStopPattern.flags);
    for (const token of MentionResolver.scan(text, null, false, false, stops).filter(t => t instanceof MentionToken)) {
      result += `${text.slice(last, token.start)}${Resources.mentionMarker}${nameOf(token)}`;
      last = token.end;
    }
    return result + text.slice(last);
  }

  private static unique(spans: readonly MentionSpan[]): readonly TeammateMention[] {
    const result = new Map<string, TeammateMention>();
    for (const span of spans)
      if (!result.has(span.mention.teammateId))
        result.set(span.mention.teammateId, span.mention);
    return [...result.values()];
  }

  private static findIn(text: string, available: readonly TeammateMention[], skipsQuotes: boolean): readonly MentionSpan[] {
    if (!text.includes(Resources.mentionMarker))
      return [];
    const ids = new Map(available.map(t => [t.teammateId, t]));
    const names = new Map(available.map(t => [TeammateName.key(t.name), t]));
    const firstWords = MentionResolver.firstWordsOf(available);
    const mostWords = Math.max(1, ...[...names.keys()].map(t => t.split(Resources.teammateNameSpace).length));
    const nextWord = new RegExp(Resources.mentionNextWordPattern.source, Resources.mentionNextWordPattern.flags);
    const result: MentionSpan[] = [];
    const hits = MentionResolver.scan(text, (start, match, emphasis) =>
      MentionResolver.findLongest(text, start, match, names, mostWords, nextWord, emphasis)
        ?? MentionResolver.findFirstWord(start, match, firstWords, emphasis), skipsQuotes, true);
    for (const hit of hits) {
      if (hit instanceof MentionSpan) {
        result.push(hit);
        continue;
      }
      const mention = ids.get(hit.teammateId);
      if (!Object.isUndefined(mention))
        result.push(new MentionSpan(mention, hit.start, hit.end));
    }
    return result;
  }

  private static scan(text: string, matchName: ((start: number, match: RegExpExecArray, emphasis: number) => MentionSpan | null) | null,
    skipsQuotes: boolean, skipsQuotedLines: boolean, stops: RegExp | null = null): readonly (MentionSpan | MentionToken)[] {
    const result: (MentionSpan | MentionToken)[] = [];
    const quotedLine = new RegExp(Resources.mentionQuotedLinePattern.source, Resources.mentionQuotedLinePattern.flags);
    const candidate = new RegExp(Resources.mentionCandidatePattern.source, Resources.mentionCandidatePattern.flags);
    const lines = new LineCursor(text);
    const unclosed = new Map<string, number>();
    let emphasis = 0;
    for (let index = 0; index < text.length;) {
      if (!Object.isNull(stops)) {
        stops.lastIndex = index;
        const stop = stops.exec(text);
        if (Object.isNull(stop))
          break;
        index = stop.index;
      }
      if (skipsQuotedLines && (index === 0 || text[index - 1] === Resources.lineSeparator)) {
        quotedLine.lastIndex = index;
        if (quotedLine.test(text)) {
          index = quotedLine.lastIndex;
          continue;
        }
      }
      const character = text[index];
      if (character === Resources.mentionEscape) {
        index += 2;
        continue;
      }
      if (character === Resources.mentionBacktick || character === Resources.mentionTilde) {
        let end = index + 1;
        while (text[end] === character)
          end++;
        if (character === Resources.mentionBacktick || end - index >= Resources.mentionFenceLength) {
          if (MentionResolver.isFence(text, lines, index, end)) {
            index = MentionResolver.afterFence(text, index, end);
            continue;
          }
          index = MentionResolver.afterCode(text, lines, index, end, skipsQuotedLines ? quotedLine : null);
          continue;
        }
      }
      if (character === Resources.lineSeparator)
        emphasis = 0;
      if (character === Resources.mentionEmphasis) {
        let end = index + 1;
        while (text[end] === character)
          end++;
        emphasis = MentionResolver.emphasisAfter(text, index, end, emphasis);
        index = end;
        continue;
      }
      if (skipsQuotes) {
        const end = MentionResolver.afterQuote(text, lines, index, unclosed);
        if (end > index) {
          index = end;
          continue;
        }
      }
      if (text.startsWith(Resources.mentionTokenOpen, index)) {
        const token = MentionToken.at(text, index);
        if (!Object.isNull(token)) {
          result.push(token);
          index = token.end;
          continue;
        }
      }
      if (character === Resources.mentionMarker && !Object.isNull(matchName)) {
        candidate.lastIndex = index;
        const match = candidate.exec(text);
        if (!Object.isNull(match)) {
          const span = matchName(index, match, emphasis);
          if (!Object.isNull(span))
            result.push(span);
          index = Object.isNull(span) ? index + match[0].length - MentionResolver.closingEmphasisOf(match[0], emphasis, new Map()) : span.end;
          continue;
        }
      }
      index++;
    }
    return result;
  }

  private static firstWordsOf(available: readonly TeammateMention[]): ReadonlyMap<string, TeammateMention | null> {
    const result = new Map<string, TeammateMention | null>();
    for (const mention of available) {
      const word = TeammateName.key(mention.name).split(Resources.teammateNameSpace)[0]!;
      const known = result.get(word);
      result.set(word, Object.isUndefined(known) || known?.teammateId === mention.teammateId ? mention : null);
    }
    return result;
  }

  private static findFirstWord(start: number, match: RegExpExecArray, firstWords: ReadonlyMap<string, TeammateMention | null>,
    emphasis: number): MentionSpan | null {
    const word = match[0].slice(Resources.mentionMarker.length);
    const closing = MentionResolver.closingEmphasisOf(word, emphasis, firstWords);
    const mention = firstWords.get(TeammateName.key(word.slice(0, word.length - closing)));
    return Object.isNullOrUndefined(mention) ? null : new MentionSpan(mention, start, start + match[0].length - closing);
  }

  private static findLongest(text: string, start: number, match: RegExpExecArray, names: ReadonlyMap<string, TeammateMention>, mostWords: number,
    nextWord: RegExp, emphasis: number): MentionSpan | null {
    const words: string[] = [];
    let end = start;
    let next: RegExpExecArray | null = match;
    let longest: MentionSpan | null = null;
    while (!Object.isNull(next) && words.length < mostWords) {
      words.push(next[1]!);
      end += next[0].length;
      const name = words.join(Resources.teammateNameSpace);
      const closing = MentionResolver.closingEmphasisOf(name, emphasis, names);
      const teammate = names.get(TeammateName.key(name.slice(0, name.length - closing)));
      if (!Object.isUndefined(teammate))
        longest = new MentionSpan(teammate, start, end - closing);
      nextWord.lastIndex = end;
      next = nextWord.exec(text);
    }
    return longest;
  }

  private static emphasisAfter(text: string, start: number, end: number, emphasis: number): number {
    if (!MentionResolver.isSpaceAt(text, end) && !MentionResolver.isWordAt(text, start - 1))
      return emphasis + end - start;
    return MentionResolver.isSpaceAt(text, start - 1) || MentionResolver.isWordAt(text, end) ? emphasis : Math.max(0, emphasis - (end - start));
  }

  private static isSpaceAt(text: string, index: number): boolean {
    return String.isNullOrWhitespace(text.charAt(index));
  }

  private static closingEmphasisOf(word: string, emphasis: number, names: ReadonlyMap<string, TeammateMention | null>): number {
    let marks = 0;
    while (word.charAt(word.length - marks - 1) === Resources.mentionEmphasis)
      marks++;
    const most = Math.min(marks, emphasis);
    if (most === 0)
      return 0;
    const start = TeammateName.key(word.slice(0, word.length - marks + 1)).slice(0, -1);
    let closing = most;
    for (const name of names.keys()) {
      const kept = name.length - start.length;
      if (kept <= marks && name === start + Resources.mentionEmphasis.repeat(Math.max(0, kept)))
        closing = Math.min(closing, marks - kept);
    }
    return closing;
  }

  private static afterQuote(text: string, lines: LineCursor, start: number, unclosed: Map<string, number>): number {
    const opener = text[start]!;
    const closers = Resources.mentionQuotes.get(opener);
    if (Object.isUndefined(closers) || MentionResolver.isWordAt(text, start - 1))
      return start;
    const end = lines.endOf(start);
    if (unclosed.get(opener) === end)
      return start;
    for (let index = start + 1; index < end; index++)
      if (closers.includes(text[index]!) && !MentionResolver.isWordAt(text, index + 1))
        return index + 1;
    unclosed.set(opener, end);
    return start;
  }

  private static isWordAt(text: string, index: number): boolean {
    return index >= 0 && index < text.length && Resources.mentionQuoteWordPattern.test(text[index]!);
  }

  private static isFence(text: string, lines: LineCursor, start: number, end: number): boolean {
    const delimiter = text.slice(start, end);
    return delimiter.length >= Resources.mentionFenceLength && lines.leadEndOf(start) === start
      && !text.slice(end, lines.endOf(end)).includes(delimiter.startsWith(Resources.mentionBacktick) ? Resources.mentionBacktick : delimiter);
  }

  private static afterFence(text: string, start: number, end: number): number {
    const delimiter = text.slice(start, end);
    const indent = MentionResolver.widthOf(text.slice(text.lastIndexOf(Resources.lineSeparator, start) + 1, start));
    for (let line = MentionResolver.lineEndOf(text, end) + 1; line < text.length;) {
      const lineEnd = MentionResolver.lineEndOf(text, line);
      const close = text.slice(line, lineEnd);
      const marker = close.trimStart();
      if (Resources.mentionFenceClosePattern.test(close) && marker.startsWith(delimiter)
        && MentionResolver.widthOf(close.slice(0, close.length - marker.length)) <= indent + Resources.mentionFenceIndent)
        return lineEnd;
      line = lineEnd + 1;
    }
    return text.length;
  }

  private static isFenceLine(text: string, lines: LineCursor, line: number): boolean {
    const opening = new RegExp(Resources.mentionFenceOpenPattern.source, Resources.mentionFenceOpenPattern.flags);
    opening.lastIndex = line;
    return opening.test(text) && MentionResolver.isFence(text, lines, lines.leadEndOf(line), opening.lastIndex);
  }

  private static widthOf(lead: string): number {
    let width = 0;
    for (const character of lead)
      width += character === Resources.mentionTab ? Resources.mentionTabWidth - width % Resources.mentionTabWidth : 1;
    return width;
  }

  private static lineEndOf(text: string, position: number): number {
    const end = text.indexOf(Resources.lineSeparator, position);
    return end < 0 ? text.length : end;
  }

  private static afterCode(text: string, lines: LineCursor, start: number, end: number, quotedLine: RegExp | null): number {
    const delimiter = text.slice(start, end);
    for (let line = end; line < text.length;) {
      const lineEnd = lines.endOf(line);
      const close = MentionResolver.closeOf(text.slice(line, lineEnd), delimiter);
      if (!Object.isNull(close))
        return line + close;
      line = lineEnd + 1;
      if (line < text.length && (MentionResolver.isFenceLine(text, lines, line) || MentionResolver.isQuotedAt(text, line, quotedLine)))
        return line;
    }
    return text.length;
  }

  private static closeOf(line: string, delimiter: string): number | null {
    for (let next = line.indexOf(delimiter); next >= 0;) {
      let close = next + delimiter.length;
      while (line[close] === delimiter[0])
        close++;
      if (delimiter.length >= Resources.mentionFenceLength || close - next === delimiter.length)
        return close;
      next = line.indexOf(delimiter, close);
    }
    return null;
  }

  private static isQuotedAt(text: string, line: number, quotedLine: RegExp | null): boolean {
    if (Object.isNull(quotedLine))
      return false;
    quotedLine.lastIndex = line;
    return quotedLine.test(text);
  }
}
