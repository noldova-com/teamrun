/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import {
  Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalScope, ApprovalStatus, PermissionRisk, QuestionOption,
  Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { AnswerLineRow } from "../../../src/app/models/answer-line-row";
import { UnseenCharacters } from "../../../src/app/models/unseen-characters";
import { Resources } from "../../../src/resources";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("AnswerLineRow", () => {
  const at = SampleData.timestamp;
  const later = new Date(Date.parse(at) + 1_000).toISOString();
  const allow = new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once);
  const deny = new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once);
  const label = "Allow‮ here";
  const options = [allow, new ApprovalOption("session", label, ApprovalOutcome.Approved, ApprovalScope.Session),
    new ApprovalOption("always", "Always", ApprovalOutcome.Approved, ApprovalScope.Always), deny];
  const ask = (id: string, kind: ApprovalKind, summary: string, payload: JsonValue = null, offered: readonly ApprovalOption[] = options,
    createdAt: string = at, isWhole: boolean = true): Approval => new Approval(id, "m2", kind, "commandExecution", summary, payload, offered,
      ApprovalStatus.Pending, null, createdAt, null, [], null, isWhole);
  const question = (status: ApprovalStatus): Approval => new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", "Which unit?", null,
    [new ApprovalOption(Resources.skipOptionId, "Skip", ApprovalOutcome.Denied, ApprovalScope.Once)], status,
    status === ApprovalStatus.Denied ? Resources.skipOptionId : null, at, later,
    [new ApprovalQuestion("unit", "Distance", "Which unit?", [new QuestionOption("Kilometers", "As the maps show it")], false, false, false)]);

  it("reads a pending command on one line, with its one way to allow once and its way to deny", () => {
    const row = new AnswerLineRow(ask("a1", ApprovalKind.Command, "npm run docs:build"), "/w");

    expect([row.heading, row.words, row.isCode, row.risk, row.line, row.allow?.id, row.deny?.id]).toEqual(["Run a command", "npm run docs:build", true, null,
      "npm run docs:build", "allow", "deny"]);
    expect([row.isPending, row.isQuestion, row.canAllow, row.chosen, row.outcome]).toEqual([true, false, true, null, null]);
  });

  it("splits a command at its spaces only and keeps each of them", () => {
    const row = new AnswerLineRow(ask("a1", ApprovalKind.Command, "grep  -n \"May\" notes/ridge-hike.md"), "/w");

    expect(row.pieces).toEqual(["grep", " ", " ", "-n", " ", "\"May\"", " ", "notes/ridge-hike.md"]);
  });

  it("allows on the line only a pending request the line shows whole that offers exactly one way to allow once", () => {
    const twice = [allow, new ApprovalOption("allow2", "Allow here", ApprovalOutcome.Approved, ApprovalScope.Once), deny];
    const rows = [ask("t", ApprovalKind.Command, "npm run build", null, twice),
      ask("n", ApprovalKind.Command, "npm run build", null, [deny]), ask("c", ApprovalKind.Command, "npm run build\nnpm test"),
      ask("d", ApprovalKind.Command, "npm run build").withDecision("deny", later),
      ask("p", ApprovalKind.Command, "npm run build", null, options, at, false)].map(t => new AnswerLineRow(t, "/w"));

    expect(rows.map(t => [t.allow?.id ?? null, t.line, t.canAllow])).toEqual([[null, "npm run build", false], [null, "npm run build", false],
      ["allow", null, false], ["allow", "npm run build", false], ["allow", null, false]]);
  });

  it("names a Codex command's folder apart from its line unless it's the chat's own, and can't allow in one it can't show as it is", () => {
    const asked = (cwd: JsonValue, chatFolder: string | null): AnswerLineRow => new AnswerLineRow(ask("a1", ApprovalKind.Command, "Run command: npm test",
      { command: "npm test", cwd, reason: null }), chatFolder);
    const rows = [asked("/w", "/w"), asked("/w/site", "/w"), asked("/w/", "/w"), asked("/W", "/w"), asked(null, null), asked("/w", null), asked(["/w"], "/w"),
      asked("/w\u202E", "/w"), asked("/w ", "/w")];

    const line = "Run command: npm test";
    expect(rows.map(t => [t.line, t.folder, t.canAllow])).toEqual([[line, null, true], [line, "/w/site", true], [line, "/w/", true], [line, "/W", true],
      [line, null, true], [line, "/w", true], [null, null, false], [null, "/w\\u{202E}", false], [null, "/w ", false]]);
  });

  it("keeps an ACP terminal's folder apart from its command", () => {
    const asked = (command: string): AnswerLineRow => new AnswerLineRow(new Approval("a1", "m2", ApprovalKind.Command, "execute",
      `${command} in /tmp`, { command, cwd: "/tmp" }, options, ApprovalStatus.Pending, null, at, null, [], null, true), "/w");
    const rows = [asked("ls"), asked("rm -rf . in  /w")];

    expect(rows.map(t => [t.words, t.folder, t.canAllow])).toEqual([["ls", "/tmp", true], ["rm -rf . in  /w", "/tmp", true]]);
  });

  it("never allows on the line a request with a part nested too deeply to show, however short its words are", () => {
    const left = ProtocolResources.formatNestedTooDeep(ProtocolResources.payloadMaximumDepth);
    const rows = [ApprovalKind.Command, ApprovalKind.FileChange, ApprovalKind.Tool]
      .flatMap(t => [ask("cut", t, "npm test", { input: { a: [left] } }), ask("whole", t, "npm test", { input: { a: [] } })])
      .map(t => new AnswerLineRow(t, "/w"));

    expect(rows.map(t => [t.isCut, t.words, t.line, t.canAllow])).toEqual([1, 2, 3]
      .flatMap(() => [[true, "npm test", null, false], [false, "npm test", "npm test", true]]));
  });

  it("puts a request of several lines on one line, with its other spaces as they are, and gives it no line to allow", () => {
    const row = new AnswerLineRow(ask("a1", ApprovalKind.Command, "cat \"May  notes.txt\"\n  && npm test\n"), "/w");

    expect([row.words, row.line, row.canAllow]).toEqual(["cat \"May  notes.txt\" && npm test ", null, false]);
  });

  it("has no way to deny when the request offers none once", () => {
    const always = new ApprovalOption("never", "Never", ApprovalOutcome.Denied, ApprovalScope.Always);
    const row = new AnswerLineRow(ask("a1", ApprovalKind.Command, "npm run build", null, [allow, always]), "/w");

    expect([row.allow?.id, row.deny]).toEqual(["allow", null]);
  });

  it("heads a tool by its kind in plain words and a permission request by its words alone, with its risk and no line", () => {
    const tool = new AnswerLineRow(ask("u", ApprovalKind.Tool, "Read the trail notes"), "/w");
    const permission = new AnswerLineRow(ask("w", ApprovalKind.Permission, "Type into a field",
      { module: "browser", subject: "pay.example.com", risk: "High", details: [] }), "/w");

    expect([tool.heading, tool.isCode, tool.risk, tool.isHighRisk, tool.line]).toEqual(["Use a tool", false, null, false, "Read the trail notes"]);
    expect([permission.heading, permission.words, permission.isCode, permission.risk, permission.isHighRisk, permission.line])
      .toEqual([null, "Type into a field", false, PermissionRisk.High, true, null]);
  });

  it("says what happened to an answered request, with the chosen option's own label, escaped, when no outcome word fits it", () => {
    const decided = ["allow", "session", "always", "deny"].map(t => new AnswerLineRow(ask("a", ApprovalKind.Command, "npm test").withDecision(t, later), "/w"));
    const withdrawn = new AnswerLineRow(ask("a", ApprovalKind.Command, "npm test").withCancellation(later), "/w");

    expect([...decided, withdrawn].map(t => [t.outcome, t.outcomeGlyph, t.isAllowed, t.isDenied])).toEqual([
      ["Allowed once", Resources.answerLineAllowedGlyph, true, false], [UnseenCharacters.escape(label), Resources.answerLineAllowedGlyph, true, false],
      ["Always allowed", Resources.answerLineAllowedGlyph, true, false], ["Denied", Resources.answerLineDeniedGlyph, false, true],
      [Resources.answerLineWithdrawn, Resources.answerLineWithdrawnGlyph, false, false]]);
    expect(decided.map(t => t.chosen?.id)).toEqual(["allow", "session", "always", "deny"]);
  });

  it("says a question was skipped or withdrawn, in a question's own words", () => {
    const rows = [ApprovalStatus.Denied, ApprovalStatus.Cancelled].map(t => new AnswerLineRow(question(t), "/w"));

    expect(rows.map(t => [t.heading, t.isQuestion, t.outcome])).toEqual([["Answer a question", true, "Skipped"], ["Answer a question", true, "Withdrawn"]]);
  });

  it("says that an ended request's keys are hidden, with the terminal's name it is given, and shows a waiting one as it came", () => {
    const keys = ask("k", ApprovalKind.Tool, "terminal_write",
      { tool: "terminal_write", input: { terminal_id: "t1", keys: ProtocolResources.maskedText } });
    const requests = [keys, keys.withDecision("deny", later)];
    const rows = [...AnswerLineRow.of(requests, "/w", t => `Terminal ${t}`), ...AnswerLineRow.of(requests, "/w")];

    expect(rows.map(t => [t.hiddenKeys, t.words, t.terminalId])).toEqual([[null, "terminal_write", null],
      ["Keys hidden · Send keys to Terminal t1", "Keys hidden · Send keys to Terminal t1", "t1"], [null, "terminal_write", null],
      ["Keys hidden · Send keys to a terminal", "Keys hidden · Send keys to a terminal", "t1"]]);
  });

  it("keeps a reply's requests in the order it gets them", () => {
    const rows = AnswerLineRow.of([ask("b", ApprovalKind.Command, "b", null, options, later), ask("c", ApprovalKind.Command, "c"),
      ask("a", ApprovalKind.Command, "a")], "/w");

    expect(rows.map(t => t.approval.id)).toEqual(["b", "c", "a"]);
  });
});
