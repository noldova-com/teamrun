/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join, resolve } from "node:path";

import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources, TurnOutcome, TurnSteer } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ApprovalKind, ContextUsage, DetailKind, QuestionAnswer } from "@noldova/teamrun.protocol";
import { DeltaStream, InvalidOperationException, PiTurn, Resources, UsageValues } from "@noldova/teamrun.providers";

import { RecordedClicks } from "../../fixtures/recorded-clicks.fixture.js";
import { RecordedSends } from "../../fixtures/recorded-sends.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class PiTurnTests {
  @TestMethod
  public async refusesAnAskItCannotBuildAndNotesIt(): Promise<void> {
    const listener = new RecordingTurnListener();
    const replies: JsonObject[] = [];
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "a1", method: "confirm", title: Resources.piApprovalTitle, message: JSON.stringify({ toolName: " " }) });
    await Wait.until(() => listener.details.length === 1, "The listener did not see a detail.");

    Assert.areEqual(JSON.stringify([{ type: "extension_ui_response", id: "a1", confirmed: false }]), JSON.stringify(replies));
    Assert.isTrue(listener.texts[0]!.startsWith(Resources.formatPiApprovalFailed("")));
    Assert.areEqual(0, listener.asks.length);
  }

  @TestMethod
  public async confirmsAFileToolInsideTheChatsScratchFolderWithoutAskingAndAsksForEveryOtherTool(): Promise<void> {
    const scratch = resolve("/data/scratch/c1");
    const listener = new RecordingTurnListener();
    const replies: JsonObject[] = [];
    const turn = new PiTurn(listener, new DeltaStream(listener, 1000), message => replies.push(message), [], scratch);
    const confirm = (id: string, toolName: string, input: JsonObject): JsonObject =>
      ({ type: "extension_ui_request", id, method: "confirm", title: Resources.piApprovalTitle, message: JSON.stringify({ toolName, input }) });

    PiTurnTests.feed(turn, confirm("w1", "write", { path: join(scratch, "probe.js"), content: "x" }), confirm("e1", "edit", { path: join(scratch, "deep", "notes.md") }),
      confirm("o1", "write", { path: resolve("/repo/a.ts") }), confirm("x1", "edit", { path: join(scratch, "..", "c2", "x.js") }), confirm("r1", "write", { path: "probe.js" }),
      confirm("b1", "bash", { command: `rm -rf ${scratch}`, path: scratch }));
    await Wait.until(() => replies.length === 6, "Pi did not get the six answers.");

    Assert.areEqual("w1:true,e1:true,o1:false,x1:false,r1:false,b1:false", replies.map(t => `${String(t["id"])}:${String(t["confirmed"])}`).join(","));
    Assert.areEqual("o1,x1,r1,b1", listener.asks.map(t => t.providerRequestId).join(","));
  }

  @TestMethod
  public async refusesAnAskWhoseFailureItCannotNoteWithoutARejectionLeftOver(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.decisionFailure = new Error("The window closed.");
    let notes = 0;
    listener.onDetailAsync = (): Promise<void> => {
      notes += 1;
      return Promise.reject(new Error("The listener failed."));
    };
    const replies: JsonObject[] = [];
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "a1", method: "confirm", title: Resources.piApprovalTitle, message: JSON.stringify({ toolName: "edit" }) });
    await Wait.until(() => notes === 2, "The listener did not get both notes.");
    await new Promise(resolve => setImmediate(resolve));
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([{ type: "extension_ui_response", id: "a1", confirmed: false }]), JSON.stringify(replies));
  }

  @TestMethod
  public async endsCompletedWhenPisRetryRecoversAFailedAttempt(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "message_end", message: { role: "assistant", stopReason: "error", errorMessage: "529 overloaded" } },
      { type: "auto_retry_start", errorMessage: "529 overloaded" },
      { type: "message_end", message: { role: "assistant", stopReason: "stop" } },
      { type: "agent_settled", aborted: false });
    await turn.drainAsync();

    Assert.areEqual(TurnOutcome.Completed, turn.outcome);
    Assert.isNull(turn.error);
  }

  @TestMethod
  public async notesARecordItCannotReadAndGoesOn(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "message_end" }, { type: "agent_settled", aborted: false });
    await turn.drainAsync();

    Assert.areEqual(TurnOutcome.Completed, turn.outcome);
    Assert.areEqual(1, listener.details.filter(t => t.kind === DetailKind.Note && t.text.startsWith("TeamRun couldn't read a message_end record from Pi: ")).length);
  }

  @TestMethod
  public async notesACompactionOnceAndNoFailureForAStoppedOrAManualOne(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "compaction_start", reason: "manual" }, { type: "compaction_end", reason: "manual", result: { summary: "S" }, aborted: false },
      { type: "compaction_end", reason: "manual", aborted: true },
      { type: "compaction_end", reason: "threshold", aborted: true },
      { type: "compaction_end", reason: "manual", aborted: false, errorMessage: "Nothing to compact" },
      { type: "compaction_end", reason: "threshold", aborted: false, errorMessage: "too large" });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([Resources.piCompacted, Resources.formatPiCompactionFailed("too large")]), JSON.stringify(listener.details.map(t => t.text)));
    Assert.areEqual("true,false,false,false,false,false", listener.compactions.join(","));
  }

  @TestMethod
  public async streamsTextAndThinkingAndAddsUpTheUsageOfEachAssistantMessage(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "message_start", message: { role: "assistant" } },
      { type: "message_update", assistantMessageEvent: { type: "thinking_delta", contentIndex: 0, delta: "Hm" } },
      { type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 1, delta: "Hel" } },
      { type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 1, delta: "lo" } },
      { type: "message_update", assistantMessageEvent: { type: "toolcall_delta", contentIndex: 2, delta: "{" } },
      { type: "message_end", message: { role: "assistant", usage: { input: 10, output: 2, cacheRead: 3, cacheWrite: 1, cost: { total: 0.5 } } } },
      { type: "message_end", message: { role: "assistant", usage: { input: 5, output: "many", cost: null } } },
      { type: "message_end", message: { role: "assistant", usage: null } },
      { type: "message_end", message: { role: "assistant", usage: { input: 0 } } },
      { type: "message_end", message: { role: "user", usage: { input: 1000 } } },
      { type: "queue_update" },
      { type: "agent_settled", aborted: false });
    await turn.drainAsync();
    const usage = turn.usage(new ContextUsage(60, 200, null));

    Assert.areEqual(JSON.stringify([[DetailKind.Reasoning, "Hm", "pi:1:0"], [DetailKind.Text, "Hello", "pi:1:1"]]),
      JSON.stringify(listener.details.map(t => [t.kind, t.text, t.providerItemId])));
    Assert.areEqual(1, listener.thinking);
    Assert.isTrue(turn.hasUsage);
    Assert.areEqual(JSON.stringify([15, 2, 0.5, 3, 1, null, 60]), JSON.stringify([usage.inputTokens, usage.outputTokens, usage.costUsd, usage.cacheReadTokens,
      usage.cacheWriteTokens, usage.reasoningTokens, usage.context?.usedTokens]));
    Assert.areEqual(TurnOutcome.Completed, turn.outcome);
    Assert.isNull(turn.error);
  }

  @TestMethod
  @TestData(true, "Interrupted", null)
  @TestData(false, "Failed", "The provider failed.")
  public async settlesAbortedOrFailedWithTheAssistantsErrorAndOnlyOnce(aborted: boolean, outcome: string, error: string | null): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "message_end", message: { role: "assistant", stopReason: "error", errorMessage: "The provider failed." } },
      { type: "agent_settled", aborted }, { type: "agent_settled", aborted: !aborted });
    turn.settle(TurnOutcome.Completed);
    await turn.drainAsync();

    Assert.areEqual(outcome, turn.outcome);
    Assert.areEqual(outcome, turn.settledOutcome);
    Assert.areEqual(error, turn.error);
    Assert.isFalse(turn.hasUsage);
  }

  @TestMethod
  public refusesItsSettledOutcomeWhileItRuns(): void {
    const turn = PiTurnTests.turn(new RecordingTurnListener(), []);

    Assert.throws(() => turn.settledOutcome, InvalidOperationException);
    Assert.isNull(turn.outcome);
  }

  @TestMethod
  public async settlesButPassesOnAFailureReportingItsLastTextOnceWhenDrained(): Promise<void> {
    const listener = new RecordingTurnListener();
    const failure = new Error("The text could not be saved.");
    const reported: string[] = [];
    listener.onDetailAsync = (detail): Promise<void> => {
      reported.push(detail.text);
      return Promise.reject(failure);
    };
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: "Hello" } });
    turn.settle(TurnOutcome.Completed);
    const thrown = await Assert.throwsAsync(() => turn.drainAsync(), Error);
    await turn.drainAsync();

    Assert.areEqual(failure, thrown);
    Assert.areEqual("Hello", reported.join(","));
    Assert.areEqual(TurnOutcome.Completed, turn.outcome);
    Assert.isNull(turn.error);
  }

  @TestMethod
  public async failsWithANoteOfItsOwnWhenNoErrorIsGiven(): Promise<void> {
    const turn = PiTurnTests.turn(new RecordingTurnListener(), []);

    turn.settle(TurnOutcome.Failed);
    await turn.drainAsync();

    Assert.areEqual(Resources.piNoResult, turn.error);
  }

  @TestMethod
  public async handlesEachEventOnlyOnceTheListenerReturnedFromTheEventBefore(): Promise<void> {
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<void>();
    listener.heldDetail = held.promise;
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "bash", args: { command: "npm test" } },
      { type: "tool_execution_start", toolCallId: "c2", toolName: "write", args: { path: "a.ts" } });
    await Wait.until(() => listener.details.length === 1, "The listener did not see the first tool.");
    await new Promise(resolve => setImmediate(resolve));
    const whileHeld = listener.details.map(t => t.providerItemId);
    const finishedWhileHeld = listener.finishedDetails.length;
    held.resolve();
    PiTurnTests.feed(turn, { type: "agent_settled", aborted: false });
    await turn.waitForSettled();
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify(["c1"]), JSON.stringify(whileHeld));
    Assert.areEqual(0, finishedWhileHeld);
    Assert.areEqual(JSON.stringify(["c1", "c2"]), JSON.stringify(listener.details.map(t => t.providerItemId)));
    Assert.areEqual(JSON.stringify(["c1", "c2"]), JSON.stringify(listener.finishedDetails.map(t => t.providerItemId)));
    Assert.areEqual(TurnOutcome.Completed, turn.outcome);
  }

  @TestMethod
  @TestData("read", { path: "index.ts" }, "Read index.ts")
  @TestData("write", { path: "index.ts" }, "Edited index.ts")
  @TestData("edit", {}, "Used edit")
  @TestData("ls", {}, "Listed the folder")
  @TestData("ls", { path: "src" }, "Listed src")
  @TestData("grep", { pattern: "parser", path: "src" }, "Searched for parser in src")
  @TestData("find", {}, "Used find")
  @TestData("WebSearch", { query: "parsers" }, "Searched the web for parsers")
  @TestData("WebSearch", {}, "Used WebSearch")
  @TestData("WebFetch", { url: "https://example.com/docs?topic=test" }, "Read example.com")
  @TestData("WebFetch", { url: "bad address" }, "Used WebFetch")
  @TestData("WebFetch", {}, "Used WebFetch")
  @TestData("lookup", { query: "arguments" }, "Used lookup")
  public async namesToolsByTheirSubject(toolName: string, args: JsonObject, expected: string): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName, args });
    await turn.drainAsync();

    Assert.areEqual(expected, listener.details.map(t => UsageValues.fieldOf(t.payload, "title")).join());
  }

  @TestMethod
  public async namesTheFileACommandReadsOnBothUpdates(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "bash", args: { command: "cat index.ts" } },
      { type: "tool_execution_end", toolCallId: "c1", toolName: "bash", result: { content: [{ type: "text", text: "hello" }] }, isError: false });
    await turn.drainAsync();

    Assert.areEqual("Read index.ts|Read index.ts", listener.details.map(t => UsageValues.fieldOf(t.payload, "title")).join("|"));
  }

  @TestMethod
  public async givesACommandToolItsShellCommandAndTheToolsLanguage(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "bash", args: { command: "npm test" } },
      { type: "tool_execution_start", toolCallId: "c2", toolName: "powershell", args: { command: "Get-ChildItem" } },
      { type: "tool_execution_start", toolCallId: "c3", toolName: "bash", args: {} },
      { type: "tool_execution_start", toolCallId: "c4", toolName: "write", args: { path: "a.ts", command: "x" } });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([["npm test", "bash"], ["Get-ChildItem", "powershell"], [null, null], [null, null]]),
      JSON.stringify(listener.details.map(t => ["shellCommand", "shellLanguage"].map(field => UsageValues.fieldOf(t.payload, field) ?? null))));
  }

  @TestMethod
  public async namesTheTeamRunToolAStepServedAndItsInputFromItsFirstReportOn(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const input = { reference: "e9", element: "Pay" };

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "mcp__teamrun__browser_click", args: input },
      { type: "tool_execution_end", toolCallId: "c1", toolName: "mcp__teamrun__browser_click", result: { content: [{ type: "text", text: "Typed" }] } },
      { type: "tool_execution_end", toolCallId: "c2", toolName: "mcp__teamrun__teamrun_list_chats" },
      { type: "tool_execution_start", toolCallId: "c3", toolName: "mcp__other__browser_type", args: input },
      { type: "tool_execution_start", toolCallId: "c4", toolName: "browser_click", args: input },
      { type: "tool_execution_start", toolCallId: "c5", toolName: "mcp__teamrun__", args: input });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([["browser_click", input, null], ["browser_click", input, "Typed"], ["teamrun_list_chats", null, null],
      [null, null, null], [null, null, null], [null, null, null]]),
      JSON.stringify(listener.details.map(t => ["servedTool", "servedInput", "output"].map(field => UsageValues.fieldOf(t.payload, field) ?? null))));
  }

  @TestMethod
  public async namesNoServedToolForAPageCallItCantReadSoThatNoRecordPairsWithIt(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const toolName = "mcp__teamrun__browser_type";

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName, args: { reference: "e1", text: "hunter2", also: 1 } },
      { type: "tool_execution_end", toolCallId: "c1", toolName, isError: true, result: { content: [{ type: "text", text: "Bad input: hunter2" }] } });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([[null, null, null], [null, null, "The call failed."]]),
      JSON.stringify(listener.details.map(t => ["servedTool", "servedInput", "output"].map(field => UsageValues.fieldOf(t.payload, field) ?? null))));
    Assert.isFalse(JSON.stringify(listener.details.map(t => [t.text, t.typed, t.payload])).includes("hunter2"));
  }

  @TestMethod
  public async showsATerminalToolsCallAsACommandStepWithItsWholeResult(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const toolName = "mcp__teamrun__terminal_run";
    const output = `${"x".repeat(Resources.maximumToolOutputLength)} end`;

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName, args: { terminal_id: "t1", command: "npm test" } },
      { type: "tool_execution_end", toolCallId: "c1", toolName, isError: false, result: { content: [{ type: "text", text: output }] } });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([[DetailKind.Command, "c1", "terminal_run", "npm test", "t1", "inProgress"],
      [DetailKind.Command, "c1", "terminal_run", "npm test", "t1", "completed"]]), JSON.stringify(listener.details.map(t =>
      [t.kind, t.providerItemId, ...["tool", "command", "terminalId", "status"].map(field => UsageValues.fieldOf(t.payload, field) ?? null)])));
    Assert.isTrue(listener.details.at(-1)?.text.includes(" end") === true);
  }

  @TestMethod
  public async keepsKeysTypedIntoATerminalOutOfEveryReport(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const toolName = "mcp__teamrun__terminal_write";
    const refusal = `Terminal t1 waits for a password. ${Resources.terminalAwaitingSecretMark}`;

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName, args: { terminal_id: "t1", keys: "hunter2" } },
      { type: "tool_execution_end", toolCallId: "c1", toolName, isError: true, result: { content: [{ type: "text", text: refusal }] } },
      { type: "tool_execution_start", toolCallId: "c2", toolName, args: { terminal_id: "t1", keys: "yes" } },
      { type: "tool_execution_end", toolCallId: "c2", toolName, isError: false, result: { content: [{ type: "text", text: "Sent." }] } });
    await turn.drainAsync();

    Assert.isFalse(JSON.stringify(listener.details).includes("hunter2"));
    Assert.areEqual(JSON.stringify(["••••••••", "••••••••", "••••••••", "••••••••"]),
      JSON.stringify(listener.details.map(t => UsageValues.fieldOf(t.payload, "command"))));
  }

  @TestMethod
  public async namesTheLanguageOfTheFileItsReadToolReadsAsUnnumberedOutput(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "read", args: { path: "src/a.py", offset: 3 } },
      { type: "tool_execution_start", toolCallId: "c2", toolName: "read", args: { path: "README" } },
      { type: "tool_execution_start", toolCallId: "c3", toolName: "read", args: {} },
      { type: "tool_execution_start", toolCallId: "c4", toolName: "write", args: { path: "a.ts" } });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([["py", null], [null, null], [null, null], [null, null]]),
      JSON.stringify(listener.details.map(t => ["readOutputLanguage", "readOutputNumbered"].map(field => UsageValues.fieldOf(t.payload, field) ?? null))));
  }

  @TestMethod
  public async namesTheFilesItsCommandsWriteAndSendTheirOutputToInEachShell(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "bash", args: { command: "npx prettier -w a.ts > logs/fmt.log 2>&1" } },
      { type: "tool_execution_start", toolCallId: "c2", toolName: "powershell", args: { command: "npm test | Tee-Object -FilePath 'test out.log'" } },
      { type: "tool_execution_start", toolCallId: "c3", toolName: "bash", args: { command: "sort < in.txt" } },
      { type: "tool_execution_start", toolCallId: "c4", toolName: "bash", args: { command: "echo 'x" } },
      { type: "tool_execution_start", toolCallId: "c5", toolName: "bash" });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([
      [["logs/fmt.log"], ["."], ["logs/fmt.log"]],
      [["test out.log"], ["."], ["test out.log"]],
      [[], [], []],
      [null, null, null],
      [null, null, null]
    ]), JSON.stringify(listener.details.map(t => ["writes", "unnamedWrites", "outputWrites"].map(field => UsageValues.fieldOf(t.payload, field) ?? null))));
  }

  @TestMethod
  public async showsToolsWithTheirOutputAndNotesForCompactionRetriesExtensionFailuresAndNotifications(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "bash", args: { command: "npm test" } },
      { type: "tool_execution_end", toolCallId: "c1", toolName: "bash", isError: true, result: { content: [{ type: "text", text: "failed" }, { type: "image" }, "x"] } },
      { type: "tool_execution_start", toolCallId: "c2", toolName: "write", args: { path: "a.ts", content: "x" } },
      { type: "tool_execution_end", toolCallId: "c2", toolName: "write", result: "plain" },
      { type: "tool_execution_start", toolCallId: "c3", toolName: "grep" },
      { type: "tool_execution_end", toolCallId: "c3", toolName: "grep", args: ["odd"], result: { content: "text" } },
      { type: "tool_execution_end", toolCallId: "c4", toolName: "ls" },
      { type: "compaction_end", result: { summary: "S" } },
      { type: "compaction_end", result: null, errorMessage: "too large" },
      { type: "compaction_end" },
      { type: "auto_retry_start", errorMessage: "529 overloaded" },
      { type: "extension_error", error: "boom" },
      { type: "extension_ui_request", id: "n1", method: "notify", message: "Heads up" });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([
      [DetailKind.Command, "bash: npm test", "c1", null, null],
      [DetailKind.Command, "bash: npm test", "c1", "failed\n\n", true],
      [DetailKind.FileChange, "write: a.ts", "c2", null, null],
      [DetailKind.FileChange, "write: a.ts", "c2", "", false],
      [DetailKind.Note, "grep", "c3", null, null],
      [DetailKind.Note, "grep", "c3", "", false],
      [DetailKind.Note, "ls", "c4", null, null],
      [DetailKind.Note, Resources.piCompacted, null, null, null],
      [DetailKind.Note, Resources.formatPiCompactionFailed("too large"), null, null, null],
      [DetailKind.Note, Resources.formatPiCompactionFailed(""), null, null, null],
      [DetailKind.Note, Resources.formatPiRetrying("529 overloaded"), null, null, null],
      [DetailKind.Note, Resources.formatPiExtensionFailed("boom"), null, null, null],
      [DetailKind.Note, "Heads up", null, null, null]]), JSON.stringify(listener.details.map(t => {
      const payload = t.payload as JsonObject | null;
      return [t.kind, t.text, t.providerItemId, payload?.["output"] ?? null, payload?.["isError"] ?? null];
    })));
  }

  @TestMethod
  public async sendsAHiddenVersionOnlyWithARequestForACallThatTypes(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);

    for (const [tool, input] of Object.entries({ terminal_write: { terminal_id: "t1", keys: "hunter2" }, write: { path: "/a", content: "b" } }))
      PiTurnTests.feed(turn, { type: "extension_ui_request", id: tool, method: "confirm", title: Resources.piApprovalTitle,
        message: JSON.stringify({ toolName: tool, input }) });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([{ tool: "terminal_write", input: { terminal_id: "t1", keys: "hunter2" } },
      { summary: "terminal_write", payload: { tool: "terminal_write", input: { terminal_id: "t1", keys: "••••••••" } } }, null]),
      JSON.stringify([listener.asks[0]?.payload, ...listener.asks.map(t => t.hidden)]));
  }

  @TestMethod
  public async asksForAToolCallThatNestsDeeperThanItReadsWithTheRestLeftOut(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const input = `${"{\"a\":".repeat(100)}{}${"}".repeat(100)}`;

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "a1", method: "confirm", title: Resources.piApprovalTitle, message: `{"toolName":"plan","input":${input}}` });
    await turn.drainAsync();

    Assert.areEqual(1, listener.asks.length);
    Assert.isTrue(JSON.stringify(listener.asks[0]?.payload).includes("levels deep, so TeamRun left the rest out."));
  }

  @TestMethod
  public async refusesAnUnreadableApprovalWithANoteThatSaysWhyAndIgnoresWhatNeedsNoAnswer(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "c2", method: "confirm", title: Resources.piApprovalTitle, message: "{" },
      { type: "extension_ui_request", id: "w1", method: "setWidget", widgetKey: "x" });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([{ type: "extension_ui_response", id: "c2", confirmed: false }]), JSON.stringify(replies));
    Assert.areEqual(0, listener.asks.length);
    Assert.areEqual(1, listener.texts.filter(u => u.startsWith(Resources.formatPiApprovalFailed(""))).length);
    Assert.areEqual(0, listener.questionAsks.length);
  }

  @TestMethod
  public asksAnExtensionsDialogsThroughTheQuestionCardAndAnswersEachWithThePersonsAnswer(): Promise<void> {
    return PiTurnTests.answerDialogs([new QuestionAnswer("s1", ["B"], null), new QuestionAnswer("c1", ["Yes"], null), new QuestionAnswer("c2", ["No"], null),
      new QuestionAnswer("i1", [], "Atlas"), new QuestionAnswer("e1", [], "Shipped the fix.")], [{ value: "B" }, { confirmed: true }, { confirmed: false }, { value: "Atlas" },
      { value: "Shipped the fix." }]);
  }

  @TestMethod
  public sendsADismissalForEachDialogThePersonDismisses(): Promise<void> {
    return PiTurnTests.answerDialogs([null, null, null, null, null], Array.from({ length: 5 }, () => ({ cancelled: true })));
  }

  @TestMethod
  public sendsADismissalForASelectAnsweredWithoutAChoice(): Promise<void> {
    return PiTurnTests.answerDialogs([new QuestionAnswer("s1", [], "C"), null, null, null, null], Array.from({ length: 5 }, () => ({ cancelled: true })));
  }

  @TestMethod
  public async dismissesADialogWithNothingToAskWithoutShowingIt(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "s1", method: "select", title: "Pick", options: [" ", 3] },
      { type: "extension_ui_request", id: "s2", method: "select", title: "Pick" },
      { type: "extension_ui_request", id: "c1", method: "confirm", title: " " },
      { type: "extension_ui_request", id: "i1", method: "input" });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify(["s1", "s2", "c1", "i1"].map(id => ({ type: "extension_ui_response", id, cancelled: true }))), JSON.stringify(replies));
    Assert.areEqual(0, listener.questionAsks.length);
  }

  @TestMethod
  public async dismissesADialogItCouldNotAskAndNotesWhy(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    listener.decisionFailure = new Error("The window closed.");
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "i1", method: "input", title: "Name?" });
    await Wait.until(() => replies.length === 1, "Pi did not get a reply.");
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([{ type: "extension_ui_response", id: "i1", cancelled: true }]), JSON.stringify(replies));
    Assert.areEqual(JSON.stringify([Resources.formatPiQuestionFailed("The window closed.")]), JSON.stringify(listener.texts));
  }

  @TestMethod
  public async dismissesADialogWhoseFailureItCannotNoteWithoutARejectionLeftOver(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    listener.decisionFailure = new Error("The window closed.");
    let notes = 0;
    listener.onDetailAsync = (): Promise<void> => {
      notes += 1;
      return Promise.reject(new Error("The listener failed."));
    };
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "e1", method: "editor", title: "Notes" });
    await Wait.until(() => notes === 1, "The listener did not get the note.");
    await new Promise(resolve => setImmediate(resolve));
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([{ type: "extension_ui_response", id: "e1", cancelled: true }]), JSON.stringify(replies));
  }

  @TestMethod
  public async dismissesADialogThatArrivesOnceTheTurnHasEndedWithoutACardAndAsksOneBefore(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    listener.heldAnswer = new Promise(() => undefined);
    const turn = PiTurnTests.turn(listener, replies);
    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "i0", method: "input", title: "Before?" });
    await turn.drainAsync();
    const before = listener.questionAsks.length;

    turn.settle(TurnOutcome.Interrupted);
    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "s1", method: "select", title: "Pick", options: ["A"] },
      { type: "extension_ui_request", id: "c1", method: "confirm", title: "Clear?", message: "This removes every message." },
      { type: "extension_ui_request", id: "a1", method: "confirm", title: Resources.piApprovalTitle, message: JSON.stringify({ toolName: "bash", input: {} }) },
      { type: "extension_ui_request", id: "e1", method: "editor", title: "Notes" });
    await turn.drainAsync();

    Assert.areEqual(JSON.stringify([1, 1]), JSON.stringify([before, listener.questionAsks.length + listener.asks.length]));
    Assert.areEqual(JSON.stringify([{ type: "extension_ui_response", id: "s1", cancelled: true }, { type: "extension_ui_response", id: "c1", confirmed: false },
      { type: "extension_ui_response", id: "a1", confirmed: false }, { type: "extension_ui_response", id: "e1", cancelled: true }]), JSON.stringify(replies));
  }

  @TestMethod
  public async closesATimedDialogsCardAMarginBeforePiGivesUp(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<readonly QuestionAnswer[] | null>();
    listener.heldAnswer = held.promise;
    const timer = new ManualTimer();
    const turn = new PiTurn(listener, new DeltaStream(listener, 1000), message => replies.push(message), [], null, timer);
    const timeout = Resources.piDialogTimeoutMargin + 50;

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "i1", method: "input", title: "Name?", timeout });
    await Wait.until(() => timer.pending === 1, "The card's close was not scheduled.");
    const scheduled = [timer.pendingWithin(49), timer.pendingWithin(50)];
    timer.advance(50);
    await Wait.until(() => listener.signals[0]?.aborted === true, "The card did not close.");

    Assert.areEqual("0,1", scheduled.join(","));
    held.resolve(null);
    await Wait.until(() => listener.texts.length === 1, "The timeout was not noted.");
    Assert.areEqual(JSON.stringify([Resources.formatPiDialogTimedOut("", "Name?")]), JSON.stringify(listener.texts));
    Assert.areEqual("[]", JSON.stringify(replies));
  }

  @TestMethod
  public async notesATimedOutConfirmByItsTitleAndItsMessage(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<readonly QuestionAnswer[] | null>();
    listener.heldAnswer = held.promise;
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "c1", method: "confirm", title: "Deploy now?", message: "It restarts the server.",
      timeout: Resources.piDialogTimeoutMargin + 1 });
    await Wait.until(() => listener.signals[0]?.aborted === true, "The card did not close.");
    held.resolve(null);
    await Wait.until(() => listener.texts.length === 1, "The timeout was not noted.");

    Assert.areEqual(JSON.stringify(["A Pi extension's question timed out, so Pi used its default answer: Deploy now?\nIt restarts the server."]),
      JSON.stringify(listener.texts));
    Assert.areEqual("[]", JSON.stringify(replies));
  }

  @TestMethod
  public async keepsTheCardOfADialogWithNoTimeoutOrTimeoutZeroOpenPastATimerAndAnswersIt(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<readonly QuestionAnswer[] | null>();
    listener.heldAnswer = held.promise;
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "i0", method: "input", title: "Zero?", timeout: 0 },
      { type: "extension_ui_request", id: "i1", method: "input", title: "None?" },
      { type: "extension_ui_request", id: "i2", method: "input", title: "Timed?", timeout: Resources.piDialogTimeoutMargin + 1 });
    await Wait.until(() => listener.signals[2]?.aborted === true, "The timed card did not close.");
    const open = listener.signals.slice(0, 2).map(t => t?.aborted);
    held.resolve([new QuestionAnswer("i", [], "Atlas")]);
    await Wait.until(() => replies.length === 2, "Pi did not get 2 replies.");

    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify(open));
    Assert.areEqual(JSON.stringify(["i0", "i1"].map(id => ({ type: "extension_ui_response", id, value: "Atlas" }))), JSON.stringify(replies));
  }

  @TestMethod
  @TestData("timeout")
  @TestData("settle")
  public closesTheCardWhenPiGivesUpOnTheDialogOrTheTurnEndsAndAnswersNothing(reason: string): Promise<void> {
    return PiTurnTests.giveUp(reason);
  }

  @TestMethod
  @TestData("allow", true)
  @TestData("deny", false)
  @TestData("failure", false)
  public asksForEachToolTheApprovalsExtensionHoldsAndAnswersWithTheDecision(decision: string, confirmed: boolean): Promise<void> {
    return PiTurnTests.approve(decision, confirmed);
  }

  @TestMethod
  public refusesTheApprovalsStillOpenWhenItSettlesAndAnswersNoneOfThem(): Promise<void> {
    return PiTurnTests.approve("held", null);
  }

  private static async approve(decision: string, confirmed: boolean | null): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<string>();
    if (decision === "failure")
      listener.decisionFailure = new Error("The window closed.");
    else if (decision === "held")
      listener.heldDecision = held.promise;
    else
      listener.decisions.push(decision, decision);
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "a1", method: "confirm", title: Resources.piApprovalTitle,
      message: JSON.stringify({ toolName: "edit", input: { path: "src/a.ts" } }) },
    { type: "extension_ui_request", id: "a2", method: "confirm", title: Resources.piApprovalTitle, message: JSON.stringify({ toolName: "custom" }) });
    await Wait.until(() => listener.asks.length === 2, "The listener did not see 2 questions.");
    if (decision === "held") {
      turn.settle(TurnOutcome.Interrupted);
      await turn.drainAsync();
      held.resolve("allow");
      await held.promise;
      await Promise.resolve();
    }
    else
      await Wait.until(() => replies.length === 2, "Pi did not get both replies.");

    Assert.areEqual(JSON.stringify([[ApprovalKind.FileChange, "edit", "edit: src/a.ts", ["allow", "deny"]], [ApprovalKind.Tool, "custom", "custom", ["allow", "deny"]]]),
      JSON.stringify(listener.asks.map(t => [t.kind, t.nativeKind, t.summary, t.options.map(u => u.id)])));
    Assert.areEqual(decision === "held", listener.signals.every(t => t?.aborted === true));
    Assert.areEqual(JSON.stringify(Object.isNull(confirmed) ? [] : [{ type: "extension_ui_response", id: "a1", confirmed },
      { type: "extension_ui_response", id: "a2", confirmed }]), JSON.stringify(replies));
    Assert.areEqual(decision === "failure" ? 2 : 0, listener.texts.filter(t => t === Resources.formatPiApprovalFailed("The window closed.")).length);
  }

  @TestMethod
  public async recordsForEachKindOfRequestWhetherItsSummaryHoldsAllOfIt(): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, replies);
    const calls = [{ toolName: "bash", input: { command: "npm test" } }, { toolName: "read", input: { path: "a.ts" } }, { toolName: "custom", input: {} },
      { toolName: "bash", input: { command: "npm test", timeout: 5 } }, { toolName: "edit", input: { path: "a.ts", edits: [] } },
      { toolName: "custom", input: { name: "x" } }, { toolName: "custom" }, { toolName: "bash", input: { command: "x".repeat(600) } }];

    PiTurnTests.feed(turn, ...calls.map((t, index) => ({ type: "extension_ui_request", id: `a${String(index)}`, method: "confirm",
      title: Resources.piApprovalTitle, message: JSON.stringify(t) })));
    await Wait.until(() => listener.asks.length === calls.length, "The listener did not see every request.");

    Assert.areEqual(JSON.stringify([true, true, true, false, false, false, false, false]), JSON.stringify(listener.asks.map(t => t.isSummaryWhole)));
  }

  private static async answerDialogs(answers: readonly (QuestionAnswer | null)[], expected: readonly JsonObject[]): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    listener.answers.push(...answers.map(t => Object.isNull(t) ? null : [t]));
    const turn = PiTurnTests.turn(listener, replies);

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "s1", method: "select", title: "Pick", options: ["A", "B", "A", " ", 3], timeout: 60000 },
      { type: "extension_ui_request", id: "c1", method: "confirm", title: "Clear?", message: "This removes every message." },
      { type: "extension_ui_request", id: "c2", method: "confirm", title: "", message: "Keep going?" },
      { type: "extension_ui_request", id: "i1", method: "input", title: "Name?", placeholder: "a name" },
      { type: "extension_ui_request", id: "e1", method: "editor", title: "Notes", prefill: "x" });
    await Wait.until(() => replies.length === 5, "Pi did not get 5 replies.");

    Assert.areEqual(JSON.stringify([
      ["s1", "select", "", "Pick", ["A", "B"], false],
      ["c1", "confirm", "Clear?", "This removes every message.", [Resources.yesLabel, Resources.noLabel], false],
      ["c2", "confirm", "", "Keep going?", [Resources.yesLabel, Resources.noLabel], false],
      ["i1", "input", "", "Name?", [], true],
      ["e1", "editor", "", "Notes", [], true]]), JSON.stringify(listener.questionAsks.map(t => [t.providerRequestId, t.nativeKind,
      ...t.questions.flatMap(u => [u.header, u.text, u.options.map(v => v.label), u.other])])));
    Assert.areEqual(JSON.stringify(["s1", "c1", "c2", "i1", "e1"].map((id, index) => ({ type: "extension_ui_response", id, ...expected[index] }))),
      JSON.stringify(replies));
  }

  private static async giveUp(reason: string): Promise<void> {
    const replies: JsonObject[] = [];
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<readonly QuestionAnswer[] | null>();
    listener.heldAnswer = held.promise;
    const turn = PiTurnTests.turn(listener, replies);
    const aborted = Promise.withResolvers<void>();

    PiTurnTests.feed(turn, { type: "extension_ui_request", id: "i1", method: "input", title: "Name?", ...reason === "timeout" ? { timeout: 1 } : {} });
    await turn.drainAsync();
    Assert.areEqual(1, listener.questionAsks.length);
    const [signal] = listener.signals;
    signal?.addEventListener("abort", () => aborted.resolve(), { once: true });
    if (reason === "settle")
      turn.settle(TurnOutcome.Interrupted);
    await aborted.promise;
    held.reject(new Error("The card closed."));
    await held.promise.catch(() => undefined);
    await Promise.resolve();
    await Wait.until(() => reason !== "timeout" || listener.texts.length === 1, "The timeout was not noted.");
    await turn.drainAsync();

    Assert.areEqual("[]", JSON.stringify(replies));
    Assert.areEqual(JSON.stringify(reason === "timeout" ? [Resources.formatPiDialogTimedOut("", "Name?")] : []), JSON.stringify(listener.texts));
  }

  @TestMethod
  public async hidesTypedTextInEveryReportOfACall(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const args = { tool: "teamrun_terminal_write", args: JSON.stringify({ terminal_id: "t1", keys: "hunter\"2" }) };
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "mcp", args },
      { type: "tool_execution_end", toolCallId: "c1", toolName: "mcp", isError: true, result: { content: [{ type: "text", text: "Bad: hunter\\\"2" }] } },
      { type: "tool_execution_start", toolCallId: "c2", toolName: "terminal_write", args: { path: "hunter2" } },
      { type: "tool_execution_end", toolCallId: "c2", toolName: "terminal_write", isError: false,
        result: { content: [{ type: "text", text: "Sent hunter2." }] } },
      { type: "tool_execution_start", toolCallId: "c3", toolName: "teamrun_browser_type", args: { reference: "e1", text: "hunter2" } });
    await turn.drainAsync();

    const input = { tool: "teamrun_terminal_write", args: JSON.stringify({ terminal_id: "t1", keys: CoreResources.maskedSecret }) };
    Assert.areEqual(JSON.stringify([["mcp", input, null], ["mcp", input, "The call failed, so the keys may not have been sent."],
      ["terminal_write", null, null], ["terminal_write", null, "The keys were sent."],
      ["teamrun_browser_type", { reference: "e1", text: CoreResources.maskedSecret }, null]]),
    JSON.stringify(listener.details.map(t => [t.text, UsageValues.fieldOf(t.payload, "input"), UsageValues.fieldOf(t.payload, "output") ?? null])));
    Assert.areEqual("hunter2", listener.details.at(-1)?.typed);
    Assert.isFalse(JSON.stringify(listener.details).includes("hunter"));
  }

  @TestMethod
  @TestData("The person refused this tool in TeamRun.", "The keys weren't sent: the call was denied.")
  @TestData("TeamRun runs this Pi chat read-only.", "The keys weren't sent: the call was denied.")
  @TestData("The person refused this tool in TeamRun. hunter2", "The call failed, so the keys may not have been sent.")
  public async saysThatADeniedCallSentNoKeysOnlyForTeamRunsOwnReasonAsAWhole(reason: string, expected: string): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "terminal_write", args: { terminal_id: "t1", keys: "hunter2" } },
      { type: "tool_execution_end", toolCallId: "c1", toolName: "terminal_write", isError: true, result: { content: [{ type: "text", text: reason }] } });
    await turn.drainAsync();

    Assert.areEqual(expected, UsageValues.fieldOf(listener.details.at(-1)?.payload, "output"));
  }

  @TestMethod
  public async saysThatADeniedCallOfTeamRunsTerminalSentNoKeys(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const toolName = "mcp__teamrun__terminal_write";
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName, args: { terminal_id: "t1", keys: "hunter2" } },
      { type: "tool_execution_end", toolCallId: "c1", toolName, isError: true,
        result: { content: [{ type: "text", text: "The person refused this tool in TeamRun." }] } });
    await turn.drainAsync();

    const denied = listener.details.at(-1);
    Assert.areEqual("$ ••••••••\nThe keys weren't sent: the call was denied.", denied?.text);
    Assert.isTrue(UsageValues.fieldOf(denied?.payload, "denied") === true);
  }

  @TestMethod
  public async storesAClicksStepsAsTheRecordPairsWithThemAndTheWindowReadsThem(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const toolName = "mcp__teamrun__browser_click";
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName, args: RecordedClicks.input },
      { type: "tool_execution_end", toolCallId: "c1", toolName, isError: false, result: { content: [{ type: "text", text: "Clicked." }] } });
    await turn.drainAsync();

    Assert.areEqual(RecordedClicks.of("Pi"), JSON.stringify(listener.details.map(t => t.payload)));
  }

  @TestMethod
  public async keepsWhoGotALongMessageAsTheWindowsSpecsReadIt(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const toolName = "mcp__teamrun__teamrun_send_message";
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName, args: RecordedSends.input },
      { type: "tool_execution_end", toolCallId: "c1", toolName, isError: false, result: { content: [{ type: "text", text: RecordedSends.result }] } });
    await turn.drainAsync();

    Assert.areEqual(RecordedSends.of("Pi"), JSON.stringify(listener.details.at(-1)?.payload));
  }

  @TestMethod
  public async namesTheToolATerminalStepServedAndItsInputWithTheKeysHiddenOnBothReports(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const run = { terminal_id: "t1", command: "npm test" };
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "mcp__teamrun__terminal_run", args: run },
      { type: "tool_execution_end", toolCallId: "c1", toolName: "mcp__teamrun__terminal_run", isError: false, result: { content: [] } },
      { type: "tool_execution_start", toolCallId: "c2", toolName: "mcp__teamrun__terminal_write", args: { terminal_id: "t1", keys: "hunter2" } },
      { type: "tool_execution_end", toolCallId: "c2", toolName: "mcp__teamrun__terminal_write", isError: false, result: { content: [] } });
    await turn.drainAsync();

    const write = { terminal_id: "t1", keys: CoreResources.maskedSecret };
    Assert.areEqual(JSON.stringify([["terminal_run", run], ["terminal_run", run], ["terminal_write", write], ["terminal_write", write]]),
      JSON.stringify(listener.details.map(t => ["servedTool", "servedInput"].map(field => UsageValues.fieldOf(t.payload, field) ?? null))));
  }

  @TestMethod
  @TestData("mcp__teamrun__browser_click", "The person refused this tool in TeamRun.", true, true)
  @TestData("mcp__teamrun__browser_click", "The person refused this tool in TeamRun.", false, false)
  @TestData("mcp__teamrun__browser_click", "TeamRun runs this Pi chat read-only.", true, false)
  @TestData("bash", "The person refused this tool in TeamRun.", true, true)
  @TestData("mcp__teamrun__terminal_run", "The person refused this tool in TeamRun.", true, true)
  @TestData("mcp__teamrun__terminal_run", "TeamRun runs this Pi chat read-only.", true, false)
  @TestData("mcp__teamrun__terminal_write", "TeamRun runs this Pi chat read-only.", true, false)
  public async marksAStepDeniedOnlyWhenThePersonRefusedIt(toolName: string, reason: string, isError: boolean, expected: boolean): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName, args: { terminal_id: "t1", keys: "y" } },
      { type: "tool_execution_end", toolCallId: "c1", toolName, isError, result: { content: [{ type: "text", text: reason }] } });
    await turn.drainAsync();

    const ended = listener.details.at(-1);
    Assert.areEqual(expected, UsageValues.fieldOf(ended?.payload, "denied") === true);
    Assert.areEqual(toolName.endsWith("terminal_write"), ended?.text.includes("The keys weren't sent: the call was denied."));
  }

  @TestMethod
  public async keepsNoTextTypedOnTheComputerNorTheResultOfItsCall(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = PiTurnTests.turn(listener, []);
    const text = "hunter&<2>\"'\\é";
    const batch = { actions: [{ action: "move", x: 1, y: 2 }, { action: "type", text }], summary: "Fills the form" };
    PiTurnTests.feed(turn, { type: "tool_execution_start", toolCallId: "c1", toolName: "mcp__teamrun__computer_type", args: { text, summary: "Types it" } },
      { type: "tool_execution_end", toolCallId: "c1", toolName: "mcp__teamrun__computer_type", isError: true,
        result: { content: [{ type: "text", text: "The person refused this tool in TeamRun." }] } },
      { type: "tool_execution_start", toolCallId: "c2", toolName: "mcp", args: { tool: "teamrun_computer_batch", args: JSON.stringify(batch) } },
      { type: "tool_execution_end", toolCallId: "c2", toolName: "mcp", isError: false, result: { content: [{ type: "text", text: `Ran ${text}` }] } },
      { type: "tool_execution_start", toolCallId: "c3", toolName: "computer_batch", args: { actions: [{ action: "type", value: text }], summary: "a" } });
    await turn.drainAsync();

    const type = { text: CoreResources.maskedSecret, summary: "Types it" };
    const hidden = { actions: [{ action: "move", x: 1, y: 2 }, { action: "type", text: CoreResources.maskedSecret }], summary: "Fills the form" };
    const routed = { tool: "teamrun_computer_batch", args: JSON.stringify(hidden) };
    Assert.areEqual(JSON.stringify([[type, null], [type, "The text wasn't typed: the call was denied."], [routed, null], [routed, "The actions ran."],
      [null, null]]),
      JSON.stringify(listener.details.map(t => ["input", "output"].map(field => UsageValues.fieldOf(t.payload, field) ?? null))));
    Assert.isFalse(JSON.stringify(listener.details).includes("hunter"));
  }

  @TestMethod
  public async saysTheModelGotAQueuedSteerAtTheNextPersonsMessagePiStartsAfterThePromptOneForEach(): Promise<void> {
    const listener = new RecordingTurnListener();
    const read: string[] = [];
    listener.onSteerQueued = (steer, given): void => void given.then(() => read.push(steer.text));
    const turn = PiTurnTests.turn(listener, []);
    const startAsync = async (role: string): Promise<string> => {
      await turn.handle(JsonReader.fromValue({ type: "message_start", message: { role } }));
      return read.join();
    };
    const refused = new TurnSteer("Refused", []);
    for (const steer of [refused, new TurnSteer("First", []), new TurnSteer("Second", [])])
      turn.queueSteer(steer);
    turn.dropSteer(refused);

    const seen: string[] = [];
    for (const role of ["user", "assistant", "toolResult", "user", "assistant", "user", "user"])
      seen.push(await startAsync(role));

    Assert.areEqual(JSON.stringify(["", "", "", "First", "First", "First,Second", "First,Second"]), JSON.stringify(seen));
  }

  private static turn(listener: RecordingTurnListener, replies: JsonObject[]): PiTurn {
    return new PiTurn(listener, new DeltaStream(listener, 1000), message => replies.push(message));
  }

  private static feed(turn: PiTurn, ...events: readonly JsonObject[]): void {
    for (const event of events)
      void turn.handle(JsonReader.fromValue(event));
  }
}
