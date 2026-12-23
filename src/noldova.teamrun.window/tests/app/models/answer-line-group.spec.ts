/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalScope, ApprovalStatus, QuestionOption } from "@noldova/teamrun.protocol";

import { AnswerLineGroup } from "../../../src/app/models/answer-line-group";
import { AnswerLineRow } from "../../../src/app/models/answer-line-row";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("AnswerLineGroup", () => {
  const at = SampleData.timestamp;
  const options = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once), new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
  const questions = [new ApprovalQuestion("unit", "Distance", "Which unit?", [new QuestionOption("Kilometers", "As the maps show it")], false, false, false)];
  const ask = (id: string, kind: ApprovalKind = ApprovalKind.Command): Approval =>
    new Approval(id, "m2", kind, "native", `Request ${id}`, kind === ApprovalKind.Permission ? { module: "browser", subject: null, risk: "High", details: [] } : null,
      options, ApprovalStatus.Pending, null, at, null, kind === ApprovalKind.Question ? questions : []);
  const answered = (id: string, kind: ApprovalKind = ApprovalKind.Command, option: string = "allow"): Approval => ask(id, kind).withDecision(option, at);
  const groupsOf = (approvals: readonly Approval[], aloneId: string = ""): readonly AnswerLineGroup[] =>
    AnswerLineGroup.of(AnswerLineRow.of(approvals, "/w"), t => t.approval.id === aloneId);
  const read = (groups: readonly AnswerLineGroup[]): readonly (readonly (string | null)[])[] =>
    groups.map(t => [t.key, t.label, t.rows.map(u => u.approval.id).join()]);

  it("folds only answered permissions in a row, and leaves waiting ones, questions and one that stands alone by themselves", () => {
    const approvals = [answered("a"), answered("b"), ask("c"), answered("d"), answered("q", ApprovalKind.Question), answered("e"), answered("f"), answered("g"), answered("h")];

    expect(read(groupsOf(approvals, "g"))).toEqual([["a", "2 commands allowed once", "a,b"], ["c", null, "c"], ["d", null, "d"], ["q", null, "q"],
      ["e", "2 commands allowed once", "e,f"], ["g", null, "g"], ["h", null, "h"]]);
    expect(groupsOf([])).toEqual([]);
  });

  it.each([
    ["file changes", [answered("a", ApprovalKind.FileChange), answered("b", ApprovalKind.FileChange)], "2 file changes allowed once"],
    ["tool calls", [answered("a", ApprovalKind.Tool, "deny"), answered("b", ApprovalKind.Tool, "deny")], "2 tool calls denied"],
    ["plans", [answered("a", ApprovalKind.Plan, "deny"), answered("b", ApprovalKind.Plan)], "2 plans: 1 not approved, 1 approved"],
    ["other permissions", [answered("a", ApprovalKind.Permission), ask("b", ApprovalKind.Permission).withCancellation(at)], "2 requests: 1 allowed once, 1 withdrawn"],
    ["several kinds", [answered("a"), answered("b", ApprovalKind.FileChange), answered("c", ApprovalKind.Tool, "deny")], "3 requests: 2 allowed once, 1 denied"]
  ])("counts %s by their answers", (_name, approvals, label) => {
    expect(groupsOf(approvals).map(t => t.label)).toEqual([label]);
  });

  it("tells which requests it holds", () => {
    const [group] = groupsOf([answered("a"), answered("b")]);

    expect([group?.isFolded, group?.holds("b"), group?.holds("c"), group?.holds(null)]).toEqual([true, true, false, false]);
  });
});
