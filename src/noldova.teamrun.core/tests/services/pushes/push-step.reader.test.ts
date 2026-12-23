/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { homedir } from "node:os";
import { join, resolve } from "node:path";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PushStepReader } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

@TestClass
export class PushStepReaderTests {
  private static readonly start: string = "2026-12-15T08:00:00.000Z";
  private static readonly end: string = "2026-12-15T08:00:05.000Z";
  private static readonly replyEnd: string = "2026-12-15T09:00:00.000Z";

  private static replyOf(details: readonly MessageDetail[], endedAt: string | null = PushStepReaderTests.replyEnd): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message("m1", "c1", 0, MessageAuthor.Provider, "m0", Object.isNull(endedAt) ? MessageStatus.Running : MessageStatus.Completed, details,
      provenance, PushStepReaderTests.start, PushStepReaderTests.start, endedAt);
  }

  private static stepOf(payload: JsonValue, endedAt: string | null = null, sequence: number = 0): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Command, "step", payload, PushStepReaderTests.start, null, [], [], endedAt);
  }

  private static resultOf(text: string, isError: boolean): MessageDetail {
    return new MessageDetail(1, DetailKind.Note, text, { toolUseId: "u1", isError }, PushStepReaderTests.end);
  }

  private static namedOf(shellOutput: string, exitCode: number | null = null, command: string = "git push origin one"): string {
    const steps = [PushStepReaderTests.stepOf({ command, exitCode, shellOutput }, PushStepReaderTests.end)];
    return PushStepReader.pushesOf(PushStepReaderTests.replyOf(steps), "/work").steps
      .map(t => `${t.branches.join()} ${t.shown.map(s => s.branch).join()}`).join(";");
  }

  private static unnamedOf(payload: JsonValue, result: MessageDetail | null = null): number {
    const details = [PushStepReaderTests.stepOf(payload, PushStepReaderTests.end), ...Object.isNull(result) ? [] : [result]];
    return PushStepReader.pushesOf(PushStepReaderTests.replyOf(details), "/work").steps.reduce((sum, t) => sum + t.unnamed, 0);
  }

  @TestMethod
  public readsTheBranchesACommandPushesByName(): void {
    Assert.areEqual("feature", PushStepReader.branchesIn("git push -u origin feature").join());
    Assert.areEqual("one,two", PushStepReader.branchesIn("git -C /a push origin HEAD:refs/heads/one +x:two 2>&1 | tail -1").join());
    Assert.areEqual("a,b", PushStepReader.branchesIn("cd x && git push origin 'a'; git push -o ci.skip origin \"b\">log").join());
    Assert.areEqual("", PushStepReader.branchesIn("git push; git push origin HEAD; git push origin \"$B\"; git status").join());
    Assert.areEqual(3, PushStepReader.unnamedIn("git push; git push origin HEAD; git push origin \"$B\"; git status"));
    Assert.areEqual(0, PushStepReader.unnamedIn("git push origin feature"));
    Assert.areEqual(1, PushStepReader.unnamedIn("git push origin HEAD:"));
  }

  @TestMethod
  public findsNoPushInLongIndentedOutput(): void {
    const blanks = " ".repeat(200_000);

    Assert.areEqual(0, PushStepReader.shownIn(`${blanks}\n+${blanks}x\n +\n${blanks}1234..5678 a -> \n 1234..5678 a b c\n [new tag] a -> b`).length);
    Assert.areEqual("b", PushStepReader.shownIn(`${blanks}+${blanks}1234...5678${blanks}a -> b`).map(t => t.branch).join());
  }

  @TestMethod
  public readsThePushesAnOutputShowsWithoutTheFetchedOnes(): void {
    const output = ["From github.com:noldova-com/app", "   1111111..2222222  main -> origin/main", " * [new branch]      other -> origin/other",
      "To github.com:noldova-com/app.git", "   abcdef0..1234567  feature -> feature", " + 1111111...7654321 fix -> fix (forced update)",
      " * [new branch]      HEAD -> new/one", " ! [rejected]        bad -> bad (fetch first)"].join("\n");

    Assert.areEqual("feature 1234567,fix 7654321,new/one null", PushStepReader.shownIn(output).map(t => `${t.branch} ${t.commit}`).join());
  }

  @TestMethod
  public takesACommandsOwnEndItsResultsEndOrItsReplysEnd(): void {
    const shownOf = (branch: string): string => ` * [new branch]      ${branch} -> ${branch}`;
    const codex = PushStepReaderTests.stepOf({ command: "git push origin a", cwd: "app", shellOutput: "", exitCode: 0 }, PushStepReaderTests.end);
    const claude = PushStepReaderTests.stepOf({ tool: "Bash", input: { command: "git push origin b" }, toolUseId: "u1", shellCommand: "git push origin b" }, null, 1);
    const result = new MessageDetail(2, DetailKind.Note, "done", { toolUseId: "u1", isError: false }, "2026-12-15T08:00:07.000Z");
    const older = PushStepReaderTests.stepOf({ command: "git push origin c", status: "completed" }, null, 3);
    const background = PushStepReaderTests.stepOf({ input: { command: "git push origin d", run_in_background: true }, output: shownOf("d") },
      PushStepReaderTests.end, 4);
    const terminal = PushStepReaderTests.stepOf({ tool: "terminal_run", shellCommand: "git push origin e", exitCode: null, output: shownOf("e") },
      PushStepReaderTests.end, 5);
    const ended = PushStepReaderTests.stepOf({ tool: "terminal_run", shellCommand: "git push origin f", exitCode: 0 }, PushStepReaderTests.end, 6);

    const read = PushStepReader.pushesOf(PushStepReaderTests.replyOf([codex, claude, result, older, background, terminal, ended]), "/work");
    const open = PushStepReader.pushesOf(PushStepReaderTests.replyOf([codex, older], null), "/work");

    Assert.areEqual("a 5,b 7,c 3600,d 3600,e 3600,f 5",
      read.steps.map(t => `${[...t.branches, ...t.shown.map(s => s.branch)].join()} ${(t.endedAt - t.startedAt) / 1000}`).join());
    Assert.areEqual("a", open.steps.map(t => t.branches.join()).join());
    Assert.areEqual(Date.parse(PushStepReaderTests.start), read.since);
  }

  @TestMethod
  public readsTeamRunsOwnToolsAndAPushShownOnlyInAScriptsOutput(): void {
    const push = PushStepReaderTests.stepOf({ servedTool: "git_push", servedInput: {}, isError: false }, PushStepReaderTests.end);
    const named = PushStepReaderTests.stepOf({ tool: "mcp__teamrun__git_push", toolUseId: "u1", status: "completed" }, PushStepReaderTests.end, 1);
    const script = PushStepReaderTests.stepOf({ input: { command: "sh release.sh" }, toolUseId: "u2" }, null, 2);
    const result = new MessageDetail(3, DetailKind.Note, "To github.com:o/r\n * [new branch] v1 -> v1", { toolUseId: "u2", isError: false }, PushStepReaderTests.end);
    const others = [PushStepReaderTests.stepOf({ input: { command: "ls" } }, null, 4), PushStepReaderTests.stepOf(null, null, 5),
      PushStepReaderTests.stepOf({ tool: "git_github_pr_create" }, null, 6)];

    const read = PushStepReader.pushesOf(PushStepReaderTests.replyOf([push, named, script, result, ...others]), "/work");

    Assert.areEqual("1,1,0", read.steps.map(t => t.unnamed).join());
    Assert.areEqual("v1", read.steps.flatMap(t => t.shown.map(s => s.branch)).join());
    Assert.areEqual("null,u1,null,null", [push, named, script, result].map(t => `${PushStepReader.startedIdOf(t)}`).join());
    Assert.areEqual("true,true,false,true", [push, named, script, result].map(t => PushStepReader.showsPush(t)).join());
    Assert.areEqual("null,null,null,u2", [push, named, script, result].map(t => `${PushStepReader.resultIdOf(t)}`).join());
    Assert.isTrue(PushStepReader.showsPush(PushStepReaderTests.stepOf({ output: "To x\n * [new branch] v1 -> v1" })));
  }

  @TestMethod
  public collectsTheFoldersCommandsRunInAndEnter(): void {
    const steps = [PushStepReaderTests.stepOf({ command: "cd ../two && git push", cwd: "one" }),
      PushStepReaderTests.stepOf({ command: "if cd; then cd \"/a b/three\"; fi; git -C \"/a b/three\" push; git -C; cd ~/four; cd ~; cd $X; {" }, null, 1)];

    const read = PushStepReader.pushesOf(PushStepReaderTests.replyOf(steps), resolve("/work"));

    Assert.areEqual([resolve("/work/one"), resolve("/work/two"), resolve("/work"), resolve("/a b/three"), join(homedir(), "four"), homedir()].join(),
      read.folders.map(t => resolve(t)).join());
  }

  @TestMethod
  public takesANamedBranchOnlyWhenTheCommandEndedWellAndWhatTheOutputShowsAnyway(): void {
    const shown = "To github.com:noldova-com/app.git\n   1111111..2222222  one -> one";

    Assert.areEqual("", PushStepReaderTests.namedOf(""));
    Assert.areEqual("one ", PushStepReaderTests.namedOf("", 0));
    Assert.areEqual("one ", PushStepReaderTests.namedOf("12 tests passed", 0));
    Assert.areEqual("", PushStepReaderTests.namedOf("1 test failed", 1, "npm test && git push origin one"));
    Assert.areEqual(" one", PushStepReaderTests.namedOf(shown, 1, "git push origin one && npm test"));
    Assert.areEqual("", PushStepReaderTests.namedOf("To github.com:noldova-com/app.git\n ! [rejected]        one -> one (fetch first)", 0,
      "git push origin one | tail -3"));
    Assert.areEqual("", PushStepReaderTests.namedOf("error: failed to push some refs to 'github.com:noldova-com/app.git'", 0, "git push origin one; date"));
    Assert.areEqual("", PushStepReaderTests.namedOf("Everything up-to-date", 0));
  }

  @TestMethod
  public takesAPushThatNamesNoBranchOnlyWhenTheCommandSucceededAndPrintedNothing(): void {
    const claude = { input: { command: "npm test && git push" }, toolUseId: "u1" };

    Assert.areEqual(1, PushStepReaderTests.unnamedOf({ command: "git push -q", shellOutput: "", exitCode: 0, status: "completed" }));
    Assert.areEqual(1, PushStepReaderTests.unnamedOf(claude, PushStepReaderTests.resultOf("(Bash completed with no output)", false)));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf(claude, PushStepReaderTests.resultOf("1 test failed", true)));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf(claude, PushStepReaderTests.resultOf("", true)));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ command: "npm test && git push", exitCode: 1, shellOutput: "" }));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ command: "git push", exitCode: 0, shellOutput: "Everything up-to-date" }));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ command: "git push", exitCode: 1, shellOutput: " ! [rejected]        one -> one (fetch first)" }));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ command: "gh pr create --fill", exitCode: 0, shellOutput: "https://github.com/noldova-com/app/pull/7" }));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ tool: "git_push", status: "declined" }));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ tool: "git_push", toolUseId: "u1" }));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf(claude));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ ...claude, input: { command: "git push", run_in_background: true } },
      PushStepReaderTests.resultOf("", false)));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ tool: "git_push", status: "cancelled" }));
    Assert.areEqual(0, PushStepReaderTests.unnamedOf({ tool: "git_push", isError: true, servedTool: "git_push" }));
  }
}
