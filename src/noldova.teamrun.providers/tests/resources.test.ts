/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { InstructionKey, SubAgentStatus } from "@noldova/teamrun.protocol";
import { Resources } from "@noldova/teamrun.providers";

@TestClass
export class ResourcesTests {
  @TestMethod
  public formatsMessagesWithAndWithoutOptionalParts(): void {
    Assert.areEqual("thread/start: nope (code -1)", Resources.formatAppServerError("thread/start", "nope", -1));
    Assert.areEqual("The Codex app-server is not running (x).", Resources.formatAppServerNotRunning("x"));
    Assert.areEqual("The Codex app-server did not answer x within the timeout.", Resources.formatAppServerTimedOut("x"));
    Assert.areEqual("The Codex app-server exited (code 1, signal null)", Resources.formatAppServerExited(1, null, " "));
    Assert.areEqual("The Codex app-server exited (code null, signal SIGTERM): tail", Resources.formatAppServerExited(null, "SIGTERM", "tail"));
    Assert.areEqual("The turn ended with status \"cancelled\".", Resources.formatTurnStatus("cancelled"));
    Assert.areEqual("Codex couldn't sign in: access denied.", Resources.formatCodexSignInFailed("access denied."));
    Assert.areEqual("Codex couldn't sign in: access denied.", Resources.formatCodexSignInFailed("access denied"));
    Assert.areEqual("TeamRun does not handle the server request m.", Resources.formatUnsupportedServerRequest("m"));
    Assert.areEqual("The effort \"ultra\" is not one Codex accepts.", Resources.formatUnknownEffort("ultra", "Codex"));
    Assert.areEqual("$ ls\nout", Resources.formatCommandStatus("ls", null, "out", null));
    Assert.areEqual("$ ls\nbash -lc ls\nout\n(exit 2)", Resources.formatCommandStatus("ls", "bash -lc ls", "out", 2));
    Assert.areEqual("ls", Resources.formatInnerCommand("ls"));
    Assert.areEqual("cd src …", Resources.formatInnerCommand("cd src\nnpm test"));
    Assert.areEqual("Moved a to b", Resources.formatFileChanges("Moved", Resources.formatMovedFile("a", "b")));
    Assert.areEqual("Apply file changes", Resources.formatFileChangeApproval(null, null));
    Assert.areEqual("Apply file changes: why (grant root /r)", Resources.formatFileChangeApproval("why", "/r"));
    Assert.areEqual("subtype", Resources.formatClaudeFailure("subtype", []));
    Assert.areEqual("subtype: a; b", Resources.formatClaudeFailure("subtype", ["a", "b"]));
    Assert.areEqual("Claude Code stopped after 400 steps, the most one reply may take. Send a message to continue, or raise Steps per reply in Settings › TeamRun › Replies.",
      Resources.formatStepLimitReached("Claude Code", 400));
    Assert.areEqual("Claude Code stopped after 1 step, the most one reply may take. Send a message to continue, or raise Steps per reply in Settings › TeamRun › Replies.",
      Resources.formatStepLimitReached("Claude Code", 1));
    Assert.areEqual("Bash: ls", Resources.formatToolWithCommand("Bash", "ls"));
    Assert.areEqual("Read (a, b)", Resources.formatToolWithKeys("Read", "a, b"));
    Assert.areEqual("Codex rerouted the model from a to b (why).", Resources.formatModelRerouted("a", "b", "why"));
    Assert.areEqual("The native session could not be resumed, so a fresh one was started: e", Resources.formatResumeFailed("e"));
    Assert.areEqual("Claude Code refused this reply's sender token, so the messages it sends with teamrun fail: e", Resources.formatClaudeSenderRefused("e"));
    Assert.areEqual("Unexpected output from the sign-in check: o", Resources.formatUnexpectedSignInOutput("o"));
    Assert.areEqual("MCP tool s/t", Resources.formatMcpToolCall("s", "t"));
    Assert.areEqual("Tool t", Resources.formatToolCall("t"));
    Assert.areEqual("Generated image: a.png", Resources.formatGeneratedImage("a.png"));
    Assert.areEqual("Web search: q", Resources.formatWebSearch("q"));
    Assert.areEqual("Searched for p", Resources.formatSearchedTitle("p", []));
    Assert.areEqual("Searched for p in a, b", Resources.formatSearchedTitle("p", ["a", "b"]));
    Assert.areEqual("Read a, b", Resources.formatReadTitle(["a", "b"]));
    Assert.areEqual("Read the start of a", Resources.formatReadStartTitle("a"));
    Assert.areEqual("Read the end of a", Resources.formatReadEndTitle("a"));
    Assert.areEqual("Listed a", Resources.formatListedTitle("a"));
    Assert.areEqual("Listed a and its subfolders", Resources.formatListedTreeTitle("a"));
    Assert.areEqual("Changed to a", Resources.formatChangedFolderTitle("a"));
  }

  @TestMethod
  public namesAStoppedTurnsStepAndEachSubAgentsStateOrNone(): void {
    Assert.areEqual("t1 Running", Resources.formatSubAgentState("t1", SubAgentStatus.Running, false, false));
    Assert.areEqual("t2 Stopped in the background, kept", Resources.formatSubAgentState("t2", SubAgentStatus.Stopped, true, true));
    Assert.areEqual("grok: a stopped turn still waits on the turn's finish; its sub-agents at the stop: none",
      Resources.formatTurnStopStuck("grok", Resources.turnStepFinish, ""));
  }

  @TestMethod
  public putsAFailedInstallMoveDownToAHoldOnlyWhenItWasTriedAgain(): void {
    Assert.areEqual("TeamRun couldn't move the new GitHub Copilot 1 download into place in d (EPERM), as something such as a virus scanner still held it, "
      + "so nothing installed was changed. Install again in a moment.", Resources.formatCopilotNotReady("1", "d", "EPERM", true));
    Assert.areEqual("TeamRun couldn't move the new GitHub Copilot 1 download into place in d (EXDEV), so nothing installed was changed.",
      Resources.formatCopilotNotReady("1", "d", "EXDEV", false));
    Assert.areEqual("TeamRun couldn't move the new Grok into place at p (EBUSY), as something such as a virus scanner still held it, so Grok was kept as it was. "
      + "Install again in a moment.", Resources.formatGrokNotReady("p", "EBUSY", true));
    Assert.areEqual("TeamRun couldn't move the new Grok into place at p, so Grok was kept as it was.", Resources.formatGrokNotReady("p", String.empty, false));
  }

  @TestMethod
  public quotesACodexCommandsOutputOnOneNamedLineAndOnlyItsEndWhenItIsLong(): void {
    const long = Resources.formatCodexCommandResult("npm test", null, `${"a".repeat(10)}${"b".repeat(Resources.maximumCodexResultLength)}`);

    Assert.areEqual("The background command \"cd src npm test\" ended with exit code 1. Its output:\n> one\n> two",
      Resources.formatCodexCommandResult("cd src\n  npm test", 1, "one\ntwo\n"));
    Assert.areEqual("The background command \"npm test\" ended with exit code 0, without output.", Resources.formatCodexCommandResult("npm test", 0, " \n"));
    Assert.areEqual(`The background command "npm test" ended. The last 8000 characters of its output, of 8010:\n> ${"b".repeat(8000)}`, long);
    Assert.areEqual(`"${"x".repeat(Resources.maximumInputValueLength)}"`, Resources.formatCodexCommandName("x".repeat(300)));
  }

  @TestMethod
  public wrapsTheRoleAsBeforeAndAsThePersonEditedIt(): void {
    Assert.areEqual("TeamRun teammate role for this turn (replaces any previous teammate role):\nBe brief\n\nTask:\n\nHi", Resources.formatRolePrompt("Be brief", "Hi"));
    Assert.areEqual("TeamRun teammate role for this turn (replaces any previous teammate role):\nNo additional teammate role instructions.\n\nTask:\n\nHi",
      Resources.formatRolePrompt(null, "Hi"));
    const edits = new Map([[InstructionKey.RolePrompt, "Role: {role}\n---\n{message}"], [InstructionKey.RoleNone, "None."]]);
    Assert.areEqual("Role: None.\n---\nHi {role}", Resources.formatRolePrompt(null, "Hi {role}", edits));
  }

  @TestMethod
  @TestData("No conversation found with session ID: 0199a2b4-1111-7222-8333-444455556666", true)
  @TestData("No message found with message.uuid of: 0199a2b4-1111-7222-8333-444455556666", true)
  @TestData("--resume requires a valid session ID or session title when used with --print.", true)
  @TestData("thread/resume: no rollout found for thread id 0199a2b4-1111-7222-8333-444455556666 (code -32600)", true)
  @TestData("invalid session id: invalid character: found `m` at 1", true)
  @TestData("Session not found: 0199a2b4-1111-7222-8333-444455556666", true)
  @TestData("Invalid params: session not found: ses_made_up_1", true)
  @TestData("Invalid params: Invalid session ID", true)
  @TestData('Invalid params: Session "0199a2b4-1111-7222-8333-444455556666" not found', true)
  @TestData(String.raw`{"message":"Session \"0199a2b4-1111-7222-8333-444455556666\" not found"}`, true)
  @TestData("Invalid params: Unknown sessionId: ses_made_up_1", true)
  @TestData('Invalid session identifier "0199a2b4-1111-7222-8333-444455556666".', true)
  @TestData('{"detail":"No such file or directory (os error 2)","code":"FS_NOT_FOUND"}', true)
  @TestData("The session 0199a2b4 no longer exists", true)
  @TestData("Internal error: OpenCode service failure", false)
  @TestData('"Method not found": session/resume', false)
  @TestData("Authentication required: Call authenticate before starting a session", false)
  @TestData("thread 0199a2b4-1111-7222-8333-444455556666 already has an active writer", false)
  @TestData("The ACP agent did not answer session/load within the timeout.", false)
  @TestData("Your session has expired. Sign in again.", false)
  public takesOnlyAnAnswerThatSaysASessionIsGoneAsItsLoss(answer: string, isLoss: boolean): void {
    Assert.areEqual(isLoss, Resources.sessionLossPatterns.some(t => t.test(answer)));
  }
}
