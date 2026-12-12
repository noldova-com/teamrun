/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalQuestion, QuestionAnswer, QuestionOption } from "@noldova/teamrun.protocol";
import { ClaudeShownQuestions, SecretMask } from "@noldova/teamrun.providers";

@TestClass
export class ClaudeShownQuestionsTests {
  private static readonly key = "sk-ant-api03-placeholder-shown-questions-notakey";

  @TestMethod
  public declinesQuestionsWhoseHiddenIdsCollideAndShowsNone(): void {
    const mask = new SecretMask(ClaudeShownQuestionsTests.key);
    const first = new ApprovalQuestion(`Use ${ClaudeShownQuestionsTests.key}?`, "Key", "Use it?", [new QuestionOption("yes", "")], false, false, false);
    const second = new ApprovalQuestion("question-1", "Other", "Other?", [new QuestionOption("no", "")], false, false, false);

    const shown = new ClaudeShownQuestions([first, second], t => mask.hide(t));

    Assert.isTrue(shown.isAmbiguous);
    Assert.areEqual(0, shown.questions.length);
  }

  @TestMethod
  public leavesAnAnswerToAnUnknownQuestionOrChoiceAsItIs(): void {
    const mask = new SecretMask(ClaudeShownQuestionsTests.key);
    const question = new ApprovalQuestion("Which?", "Which", "Which?", [new QuestionOption(`a ${ClaudeShownQuestionsTests.key}`, "")], false, true, false);

    const shown = new ClaudeShownQuestions([question], t => mask.hide(t));
    const answers = shown.answersOf([new QuestionAnswer("Which?", ["typed"], null), new QuestionAnswer("Unknown?", ["b"], "text")]);

    Assert.isFalse(shown.isAmbiguous);
    Assert.areEqual(JSON.stringify([new QuestionAnswer("Which?", ["typed"], null).toJson(), new QuestionAnswer("Unknown?", ["b"], "text").toJson()]),
      JSON.stringify(answers.map(t => t.toJson())));
  }
}
