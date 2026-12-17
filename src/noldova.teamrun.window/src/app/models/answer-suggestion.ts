/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MentionResolver, type PersonFlag, TeammateMention } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class AnswerSuggestion {
  public readonly draft: string;
  public readonly position: number;
  public readonly inserted: string;
  public readonly start: number;
  public readonly end: number;

  private constructor(draft: string, position: number, before: string, answer: string, after: string) {
    this.draft = draft;
    this.position = position;
    this.inserted = before + answer + after;
    this.start = position + before.length;
    this.end = this.start + answer.length;
  }

  public static under(draft: string, flag: PersonFlag, name: string | undefined, answer: string): AnswerSuggestion {
    return new AnswerSuggestion(draft, draft.length, Resources.formatSuggestedAnswerStart(draft, flag, name), answer, String.empty);
  }

  public static above(draft: string, flag: PersonFlag, name: string | undefined, answer: string): AnswerSuggestion {
    return new AnswerSuggestion(draft, 0, Resources.formatNamedFlagQuote(flag, name), answer, draft.length === 0 ? String.empty : Resources.paragraphSeparator);
  }

  public static endsInCode(draft: string): boolean {
    const end = draft + Resources.paragraphSeparator + Resources.formatMention(Resources.codeProbeName);
    return MentionResolver.find(end, [new TeammateMention(Resources.codeProbeName, Resources.codeProbeName)]).at(-1)?.end !== end.length;
  }

  public get text(): string {
    return this.draft.slice(0, this.position) + this.inserted + this.draft.slice(this.position);
  }

  public get rest(): string {
    return this.text.slice(0, this.start) + this.text.slice(this.end);
  }
}
