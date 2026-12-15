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
import { CommandScan, PushStepReader } from "@noldova/teamrun.core";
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

  @TestMethod
  public readsTheBranchesACommandPushesByName(): void {
    Assert.areEqual("feature", PushStepReader.branchesIn("git push -u origin feature").join());
    Assert.areEqual("one,two", PushStepReader.branchesIn("git -C /a push origin HEAD:refs/heads/one +x:two 2>&1 | tail -1").join());
    Assert.areEqual("a,b", PushStepReader.branchesIn("cd x && git push origin 'a'; git push -o ci.skip origin \"b\">log").join());
    Assert.areEqual("", PushStepReader.branchesIn("git push; git push origin HEAD; git push origin \"$B\"; git status").join());
    Assert.areEqual(3, PushStepReader.unnamedIn("git push; git push origin HEAD; git push origin \"$B\"; git status"));
    Assert.areEqual(1, PushStepReader.unnamedIn("gh pr create --title x"));
    Assert.areEqual(0, PushStepReader.unnamedIn("git push origin feature"));
    Assert.areEqual(1, PushStepReader.unnamedIn("git push origin HEAD:"));
  }

  @TestMethod
  public takesOnlyGitsPushCommandAlsoInsideAShellsText(): void {
    for (const command of ["git log --grep=push", "git log push", "git commit -m \"git push origin a\"", "git stash push -m x", "git -C push status", "echo push", "git", "git x\\"])
      Assert.areEqual(0, PushStepReader.unnamedIn(command) + PushStepReader.branchesIn(command).length, command);
    Assert.areEqual("a", PushStepReader.branchesIn("/bin/zsh -lc 'cd \"x y\" && git push origin a'").join());
    Assert.areEqual("b", PushStepReader.branchesIn("bash -c \"git -c user.name=x -C \\\"/a b\\\" push origin b\"").join());
    Assert.areEqual("g", PushStepReader.branchesIn("git -C \"C:\\\\app\\\\\" push origin g").join());
    Assert.areEqual("h", PushStepReader.branchesIn("echo \"open\\\ngit push origin h").join());
    Assert.areEqual("c", PushStepReader.branchesIn("sudo /usr/bin/git --no-pager push \\\n  origin c > log 2>&1").join());
    Assert.areEqual("d,e", PushStepReader.branchesIn("(git push origin d); x=$(git.exe push origin e)").join());
    Assert.areEqual("f", PushStepReader.branchesIn("git commit -F - <<EOF\nDon't stop\nEOF\ngit push origin f").join());
  }

  @TestMethod
  public readsACommandsCharactersAFewTimesAtMostHoweverLongItIs(): void {
    const length = 20_000;
    const quote = "\"";
    const texts = [" ".repeat(length), "\n".repeat(length), "git ".repeat(length), "git -C ".repeat(length), "git push ".repeat(length), "cd\n".repeat(length),
      "a".repeat(length), quote.repeat(length + 1), "'\"".repeat(length), `${quote}${"\\\"".repeat(length)}`, `'${quote}${"a ".repeat(length)}`,
      "\\".repeat(length + 1), `${quote}${"\\\\\\\"' ".repeat(length)}`, "'\n".repeat(length), `bash -c '${"git ".repeat(length)}'`];

    for (const text of texts) {
      const { reads } = new CommandScan(text);
      Assert.isTrue(reads >= text.length / 2 && reads <= text.length * 4, `${reads} reads of ${text.length} characters: ${text.slice(0, 20)}`);
    }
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
    const codex = PushStepReaderTests.stepOf({ command: "git push origin a", cwd: "app", shellOutput: "" }, PushStepReaderTests.end);
    const claude = PushStepReaderTests.stepOf({ tool: "Bash", input: { command: "git push origin b" }, toolUseId: "u1", shellCommand: "git push origin b" }, null, 1);
    const result = new MessageDetail(2, DetailKind.Note, "done", { toolUseId: "u1", isError: false }, "2026-12-15T08:00:07.000Z");
    const older = PushStepReaderTests.stepOf({ command: "git push origin c" }, null, 3);
    const background = PushStepReaderTests.stepOf({ input: { command: "git push origin d", run_in_background: true } }, PushStepReaderTests.end, 4);
    const terminal = PushStepReaderTests.stepOf({ tool: "terminal_run", shellCommand: "git push origin e", exitCode: null }, PushStepReaderTests.end, 5);
    const ended = PushStepReaderTests.stepOf({ tool: "terminal_run", shellCommand: "git push origin f", exitCode: 0 }, PushStepReaderTests.end, 6);

    const read = PushStepReader.pushesOf(PushStepReaderTests.replyOf([codex, claude, result, older, background, terminal, ended]), "/work");
    const open = PushStepReader.pushesOf(PushStepReaderTests.replyOf([codex, older], null), "/work");

    Assert.areEqual("a 5 true,b 7 true,c 3600 false,d 3600 false,e 3600 false,f 5 true",
      read.steps.map(t => `${t.branches.join()} ${(t.endedAt - t.startedAt) / 1000} ${t.isEndKnown}`).join());
    Assert.areEqual("a", open.steps.map(t => t.branches.join()).join());
    Assert.areEqual(Date.parse(PushStepReaderTests.start), read.since);
  }

  @TestMethod
  public readsTeamRunsOwnToolsAndAPushShownOnlyInAScriptsOutput(): void {
    const push = PushStepReaderTests.stepOf({ servedTool: "git_push", servedInput: {} }, PushStepReaderTests.end);
    const open = PushStepReaderTests.stepOf({ tool: "mcp__teamrun__git_github_pr_create", toolUseId: "u1" }, PushStepReaderTests.end, 1);
    const script = PushStepReaderTests.stepOf({ input: { command: "sh release.sh" }, toolUseId: "u2" }, null, 2);
    const result = new MessageDetail(3, DetailKind.Note, "To github.com:o/r\n * [new branch] v1 -> v1", { toolUseId: "u2", isError: false }, PushStepReaderTests.end);
    const others = [PushStepReaderTests.stepOf({ input: { command: "ls" } }, null, 4), PushStepReaderTests.stepOf(null, null, 5),
      PushStepReaderTests.stepOf({ tool: "git_status" }, null, 6)];

    const read = PushStepReader.pushesOf(PushStepReaderTests.replyOf([push, open, script, result, ...others]), "/work");

    Assert.areEqual("1 false,1 true,0 false", read.steps.map(t => `${t.unnamed} ${t.opensPullRequest}`).join());
    Assert.areEqual("v1", read.steps.flatMap(t => t.shown.map(s => s.branch)).join());
    Assert.areEqual("null,u1,null,null", [push, open, script, result].map(t => `${PushStepReader.startedIdOf(t)}`).join());
    Assert.areEqual("true,true,false,true", [push, open, script, result].map(t => PushStepReader.showsPush(t)).join());
    Assert.areEqual("null,null,null,u2", [push, open, script, result].map(t => `${PushStepReader.resultIdOf(t)}`).join());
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
}
