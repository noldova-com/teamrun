/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ApprovalQuestion, QuestionAnswer, QuestionOption } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class ClaudeShownQuestions {
  public readonly questions: readonly ApprovalQuestion[];
  public readonly isAmbiguous: boolean;
  readonly #ids: Map<string, string> = new Map();
  readonly #labels: Map<string, Map<string, string>> = new Map();

  public constructor(questions: readonly ApprovalQuestion[], hide: (text: string) => string) {
    let ambiguous = false;
    const shown: ApprovalQuestion[] = [];
    for (const [index, question] of questions.entries()) {
      const hiddenId = hide(question.id);
      const id = hiddenId === question.id ? question.id : `${Resources.claudeShownQuestionPrefix}${index + 1}`;
      if (this.#ids.has(id))
        ambiguous = true;
      this.#ids.set(id, question.id);
      const labels: Map<string, string> = new Map();
      const options: QuestionOption[] = [];
      for (const option of question.options) {
        const label = hide(option.label);
        if (labels.has(label))
          ambiguous = true;
        labels.set(label, option.label);
        options.push(new QuestionOption(label, hide(option.description)));
      }
      this.#labels.set(id, labels);
      if (!ambiguous)
        shown.push(new ApprovalQuestion(id, hide(question.header), hide(question.text), options, question.multiple, question.other, question.secret));
    }
    this.questions = ambiguous ? [] : shown;
    this.isAmbiguous = ambiguous;
  }

  public answersOf(answers: readonly QuestionAnswer[]): readonly QuestionAnswer[] {
    return answers.map(t => new QuestionAnswer(ClaudeShownQuestions.originalOf(this.#ids, t.questionId), t.choices.map(u => this.choiceOf(t.questionId, u)),
      t.text));
  }

  private choiceOf(questionId: string, choice: string): string {
    const labels = this.#labels.get(questionId);
    return Object.isUndefined(labels) ? choice : ClaudeShownQuestions.originalOf(labels, choice);
  }

  private static originalOf(shown: ReadonlyMap<string, string>, text: string): string {
    const original = shown.get(text);
    return Object.isUndefined(original) ? text : original;
  }
}
