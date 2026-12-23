/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import type { ApprovalQuestion, QuestionAnswer } from "@noldova/teamrun.protocol";

import { LocalResources } from "../services/local/local-resources.js";
import { LocalToolResult } from "./local-tool-result.js";

export class LocalAnswersResult extends LocalToolResult {
  private readonly questions: readonly ApprovalQuestion[];
  private readonly answers: readonly QuestionAnswer[];

  public constructor(questions: readonly ApprovalQuestion[], answers: readonly QuestionAnswer[]) {
    super(LocalAnswersResult.write(questions, answers, Number.POSITIVE_INFINITY, []), false);
    this.questions = [...questions];
    this.answers = [...answers];
  }

  public override textWithin(length: number, notes: readonly string[]): string {
    let part = Number.POSITIVE_INFINITY;
    let text = LocalAnswersResult.write(this.questions, this.answers, part, notes);
    while (text.length > length && part > LocalResources.answerPartLength) {
      part = Math.max(LocalResources.answerPartLength, Math.min(length, Math.floor(part / 2)));
      text = LocalAnswersResult.write(this.questions, this.answers, part, notes);
    }
    return text;
  }

  private static write(questions: readonly ApprovalQuestion[], answers: readonly QuestionAnswer[], part: number, notes: readonly string[]): string {
    return JSON.stringify({
      answers: questions.map(t => LocalAnswersResult.tell(t, answers.find(u => u.questionId === t.id), part)),
      ...notes.length === 0 ? {} : { notes: [...notes] }
    });
  }

  private static tell(question: ApprovalQuestion, answer: QuestionAnswer | undefined, part: number): JsonObject {
    const text = LocalAnswersResult.cut(question.text, part);
    return Object.isUndefined(answer) ? { question: text, answered: false }
      : { question: text, answered: true, chosen: answer.choices.map(t => LocalAnswersResult.cut(t, part)),
        written: Object.isNull(answer.text) ? null : LocalAnswersResult.cut(answer.text, part) };
  }

  private static cut(text: string, part: number): string {
    const shorter = LocalResources.shorten(text, part);
    return shorter.length < text.length ? shorter : text;
  }
}
