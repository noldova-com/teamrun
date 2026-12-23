/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalRefusal, ApprovalScope, ApprovalStatus, QuestionOption } from "@noldova/teamrun.protocol";

import { AnsweredRequest } from "../../../src/app/models/answered-request";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("AnsweredRequest", () => {
  const at = SampleData.timestamp;
  const options = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption("session", "Allow here", ApprovalOutcome.Approved, ApprovalScope.Session),
    new ApprovalOption("never", "Not here", ApprovalOutcome.Denied, ApprovalScope.Session)];
  const questions = [new ApprovalQuestion("unit", "Distance", "Which unit?", [new QuestionOption("Kilometers", "As the maps show it")], false, false, false)];
  const ask = (kind: ApprovalKind, summary: string, payload: JsonValue = null): Approval =>
    new Approval("a", "m2", kind, "native", summary, payload, options, ApprovalStatus.Pending, null, at, null, kind === ApprovalKind.Question ? questions : []);
  const read = (approval: Approval, words: string = approval.summary, keys: string | null = null, folder: string | null = null): AnsweredRequest =>
    new AnsweredRequest(approval, words, keys, folder, "/work");

  it.each([
    ["a command without its shell", ask(ApprovalKind.Command, "Run command: npm test", { command: "/bin/zsh -lc 'npm  test\n  && ls'" }), "npm  test && ls"],
    ["a command whose payload names none", ask(ApprovalKind.Command, " npm test ", { command: " " }), "npm test"],
    ["a command without a payload", ask(ApprovalKind.Command, "npm test"), "npm test"],
    ["a file change as its row had it", ask(ApprovalKind.FileChange, "notes.md"), "notes.md"]
  ])("names %s", (_name, approval, words) => {
    expect(read(approval.withDecision("allow", at)).words).toBe(words);
  });

  it("names a tool by its title and hidden keys by their own words", () => {
    const tool = ask(ApprovalKind.Tool, "Read the trail notes").withDecision("allow", at);

    expect([read(tool).words, read(tool, "x", "Keys hidden").words]).toEqual(["Read the trail notes", "Keys hidden"]);
  });

  it.each([[null, null], ["/work/site", "site"], ["/work/site/docs", "site/docs"], ["/workshop/notes", "notes"], ["C:\\notes\\site", "site"], ["/", "/"], ["/work/", "work"]])(
    "shows the folder %s as %s", (folder, shown) => {
      expect(read(ask(ApprovalKind.Command, "ls").withDecision("allow", at), "ls", null, folder).folder).toBe(shown);
    });

  it("says that a plan was approved or not, under the plan's title", () => {
    const plan = ask(ApprovalKind.Plan, "Move the cache", { plan: "# Move the cache" });

    expect(["allow", "never"].map(t => read(plan.withDecision(t, at))).map(t => [t.words, t.answer, t.isByYou, t.outcome, t.tally]))
      .toEqual([["Move the cache", "Approved", true, "approved", "approved"], ["Move the cache", "Not approved", true, "not approved", "not approved"]]);
  });

  it("says how it was answered, by whom, and in what words a run and a line of messages count it", () => {
    const command = ask(ApprovalKind.Command, "ls");
    const question = ask(ApprovalKind.Question, "Which unit?");
    const requests = [...["allow", "session", "never"].map(t => command.withDecision(t, at)), command.withCancellation(at),
      question.withDecision("allow", at), question.withCancellation(at), command.withRefusal(null, at, ApprovalRefusal.Expired),
      command.withRefusal("never", at, ApprovalRefusal.Restricted)].map(t => read(t));

    expect(requests.map(t => [t.answer, t.isByYou, t.outcome, t.tally])).toEqual([["Allowed once", true, "allowed once", "allowed"], ["You chose \"Allow here\"", false, "allowed", "allowed"],
      ["You chose \"Not here\"", false, "denied", "denied"], ["Withdrawn", false, "withdrawn", "withdrawn"], ["Answered", true, "answered", "answered"],
      ["Withdrawn", false, "withdrawn", "withdrawn"], ["Expired", false, "expired", "expired"], ["Denied by TeamRun", false, "denied", "denied by TeamRun"]]);
  });
});
