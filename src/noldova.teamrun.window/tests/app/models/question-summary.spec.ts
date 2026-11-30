/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Approval, ApprovalKind, ApprovalQuestion, ApprovalStatus, QuestionAnswer, QuestionOption } from "@noldova/teamrun.protocol";

import { QuestionSummary } from "../../../src/app/models/question-summary";
import { Resources } from "../../../src/resources";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("QuestionSummary", () => {
  const questions = [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false),
    new ApprovalQuestion("notes", "", "Anything else?", [], false, true, false)];
  const pending = new Approval("q1", "m9", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Pending,
    null, SampleData.timestamp, null, questions);
  const answered = new Approval("q1", "m9", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Approved,
    "yes", SampleData.timestamp, SampleData.timestamp, questions, [new QuestionAnswer("platform", ["Web"], "Also desktop"), new QuestionAnswer("notes", [], "None")]);
  const partly = new Approval("q1", "m9", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Approved,
    "yes", SampleData.timestamp, SampleData.timestamp, questions, [new QuestionAnswer("platform", ["Web"], null)]);

  it("labels each question by its header, or its text without one, and joins its choices and text", () => {
    expect(QuestionSummary.of(answered).map(t => [t.questionId, t.label, t.reply]))
      .toEqual([["platform", "Platform", "Web, Also desktop"], ["notes", "Anything else?", "None"]]);
  });

  it("says an answer is hidden when none came for a question", () => {
    expect([partly, pending].map(t => QuestionSummary.of(t).map(u => [u.questionId, u.label, u.reply]))).toEqual([
      [["platform", "Platform", "Web"], ["notes", "Anything else?", Resources.questionHiddenAnswer]],
      [["platform", "Platform", Resources.questionHiddenAnswer], ["notes", "Anything else?", Resources.questionHiddenAnswer]]]);
  });

  it("labels a question with a blank header by its text", () => {
    const blank = new Approval("q1", "m9", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Pending,
      null, SampleData.timestamp, null, [new ApprovalQuestion("notes", "  ", "Anything else?", [], false, true, false)]);

    expect(QuestionSummary.of(blank).map(t => t.label)).toEqual(["Anything else?"]);
  });
});
