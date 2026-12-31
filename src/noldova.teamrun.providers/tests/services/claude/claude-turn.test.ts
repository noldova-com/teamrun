/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EffortLevel } from "@anthropic-ai/claude-agent-sdk";

import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources, TurnOutcome } from "@noldova/teamrun.core";
import { ApprovalKind, DetailKind, QuestionAnswer, ReplyAction, ReplyPlan, Resources as ProtocolResources, SubAgent } from "@noldova/teamrun.protocol";
import { ClaudeDiagnostics, ClaudePlan, ClaudeSubAgents, ClaudeTasks, ClaudeTurn, DeltaStream, Resources, SecretMask, TerminalSecrets, UsageValues }
  from "@noldova/teamrun.providers";

import { FakeClaudeQuery } from "../../fixtures/fake-claude-query.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SdkMessages } from "../../fixtures/sdk-messages.fixture.js";
import { TurnFeed } from "../../fixtures/turn-feed.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class ClaudeTurnTests {
  private static readonly questions: Record<string, unknown> = {
    questions: [
      { question: "Which platform?", header: "Platform", options: [{ label: "Desktop app", description: "The window" }, { label: "Web", description: "A browser" }], multiSelect: false },
      { question: "Which parts?", header: "Parts", options: [{ label: "Attachments", description: "Files" }, { label: "Slash commands", description: "Commands" }], multiSelect: true }
    ]
  };

  @TestMethod
  public async endsWithoutWaitingForAPlanUseReadClaudeLeavesOpenAndReportsOneThatCameInTime(): Promise<void> {
    const hung = new RecordingTurnListener();
    const hanging = new FakeClaudeQuery([SdkMessages.init("s-90", "none", null, []), SdkMessages.success("s-90", "Done")]);
    hanging.planUsageHang = true;
    const read = new RecordingTurnListener();
    const reading = new FakeClaudeQuery([SdkMessages.init("s-91", "none", null, []), SdkMessages.success("s-91", "Done")]);
    reading.planUsageResult = { rate_limits_available: true, rate_limits: { five_hour: { utilization: 20, resets_at: "2026-10-22T15:00:00Z" } } };
    const hour = 3_600_000;
    const ended = new ClaudeTurn(hung, null, new DeltaStream(hung, 1), null, undefined, hour);

    await TurnFeed.consume(ended, hanging);
    await TurnFeed.consume(new ClaudeTurn(read, null, new DeltaStream(read, 1), null, undefined, hour), reading);

    Assert.areEqual(TurnOutcome.Completed, ended.outcome);
    Assert.areEqual(0, hung.planUsages.length);
    Assert.areEqual("FiveHour 20", read.planUsages.map(t => t.map(w => `${w.name} ${w.usedPercent}`).join(";")).join(","));
  }

  @TestMethod
  public async endsATurnWhoseListenerFailsToTakeThePlanUse(): Promise<void> {
    const listener = new RecordingTurnListener();
    let offered = 0;
    listener.onPlanUsageAsync = () => {
      offered += 1;
      return Promise.reject(new Error("The plan use wasn't kept"));
    };
    const query = new FakeClaudeQuery([SdkMessages.init("s-92", "none", null, []), SdkMessages.success("s-92", "Done")]);
    query.planUsageResult = { rate_limits_available: true, rate_limits: { five_hour: { utilization: 20, resets_at: "2026-10-22T15:00:00Z" } } };
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));

    await TurnFeed.consume(turn, query);

    Assert.areEqual(1, offered);
    Assert.areEqual(TurnOutcome.Completed, turn.outcome);
    Assert.areEqual(0, listener.planUsages.length);
  }

  @TestMethod
  public async settlesAnInterruptedStreamAfterTheTimerWithoutRepeatingCompletedBlocks(): Promise<void> {
    const listener = new RecordingTurnListener();
    const diagnostics = new ClaudeDiagnostics();
    diagnostics.keep(new SecretMask("placeholder-for-stream-masking"));
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1, diagnostics));
    const query = new FakeClaudeQuery([]);
    const id = "33333333-3333-3333-3333-333333333333";
    await turn.handle(SdkMessages.messageStart("s-3", id), query);
    await turn.handle(SdkMessages.thinkingDelta("s-3", id, 0, "Thinking"), query);
    await turn.handle(SdkMessages.assistant(id, [SdkMessages.thinking("Finished")], "claude-opus-5"), query);
    await turn.handle(SdkMessages.textDelta("s-3", id, 1, "short text"), query);
    await Wait.until(() => listener.details.some(t => t.text === "short "), "The timer never reported the visible prefix.");

    turn.markInterrupted();
    await turn.finishAsync();
    await turn.finishAsync();

    Assert.areEqual(TurnOutcome.Interrupted, turn.outcome);
    Assert.areEqual(JSON.stringify(["Finished", "short ", "short text"]), JSON.stringify(listener.details.map(t => t.text)));
    Assert.areEqual("s-3:stream1:1", listener.details.at(-1)?.providerItemId);
  }

  @TestMethod
  public async settlesPendingTextAndReasoningWithTheMaskAloneOnInterruption(): Promise<void> {
    const listener = new RecordingTurnListener();
    const diagnostics = new ClaudeDiagnostics();
    const marker = "placeholder-for-stream-masking";
    diagnostics.keep(new SecretMask(marker));
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 60_000, diagnostics));
    const query = new FakeClaudeQuery([]);
    const id = "33333333-3333-3333-3333-333333333333";
    await turn.handle(SdkMessages.messageStart("s-3", id), query);
    await turn.handle(SdkMessages.thinkingDelta("s-3", id, 0, "Idea"), query);
    await turn.handle(SdkMessages.textDelta("s-3", id, 1, marker.slice(0, 10)), query);
    await turn.handle(SdkMessages.textDelta("s-3", id, 1, marker.slice(10) + " done"), query);

    turn.markInterrupted();
    await turn.finishAsync();

    Assert.areEqual(JSON.stringify([[DetailKind.Reasoning, "Idea"], [DetailKind.Text, Resources.hiddenProcessSecret + " done"]]),
      JSON.stringify(listener.details.map(t => [t.kind, t.text])));
  }

  @TestMethod
  public async replacesEachStreamedBlockWhenTheBlocksArriveOneMessageAtATime(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const first = "33333333-3333-3333-3333-333333333333";
    const second = "44444444-4444-4444-4444-444444444444";
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-3", "none", null, []),
      SdkMessages.messageStart("s-3", first),
      SdkMessages.thinkingDelta("s-3", first, 0, "Pond"),
      SdkMessages.blockStop("s-3", first, 0),
      SdkMessages.assistant("55555555-5555-5555-5555-555555555555", [SdkMessages.thinking("Pondering")], "claude-opus-5"),
      SdkMessages.textDelta("s-3", first, 1, "Hel"),
      SdkMessages.textDelta("s-3", first, 1, "lo"),
      SdkMessages.blockStop("s-3", first, 1),
      SdkMessages.assistant("66666666-6666-6666-6666-666666666666", [SdkMessages.text("Hello!")], "claude-opus-5"),
      SdkMessages.assistant("77777777-7777-7777-7777-777777777777", [SdkMessages.toolUse("tool-1", "Bash", { command: "ls" })], "claude-opus-5"),
      SdkMessages.messageStart("s-3", second),
      SdkMessages.textDelta("s-3", second, 0, "Do"),
      SdkMessages.assistant("88888888-8888-8888-8888-888888888888", [SdkMessages.text("Done.")], "claude-opus-5"),
      SdkMessages.success("s-3", "Done.")
    ]);

    await TurnFeed.consume(turn, query);

    const texts = listener.details.filter(t => t.kind === DetailKind.Text);
    Assert.areEqual(JSON.stringify(["s-3:stream1:1", "s-3:stream2:0"]), JSON.stringify([...new Set(texts.map(t => t.providerItemId))]));
    Assert.areEqual("Hello!", texts.filter(t => t.providerItemId === "s-3:stream1:1").at(-1)?.text);
    Assert.areEqual("Done.", texts.at(-1)?.text);
    Assert.areEqual("Pondering", listener.details.filter(t => t.providerItemId === "s-3:stream1:0").at(-1)?.text);
  }

  @TestMethod
  public async growsStreamedBlocksThenReusesTheirIdsForTheCompleteMessage(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const uuid = "22222222-2222-2222-2222-222222222222";
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-2", "none", null, []),
      SdkMessages.messageStart("s-2", uuid),
      SdkMessages.thinkingDelta("s-2", uuid, 0, "Pond"),
      SdkMessages.textDelta("s-2", uuid, 1, "Hel"),
      SdkMessages.textDelta("s-2", uuid, 1, "lo"),
      SdkMessages.otherDelta("s-2", uuid, 2),
      SdkMessages.blockStop("s-2", uuid, 1),
      SdkMessages.textDelta("s-2", uuid, 1, " ignored", "parent-tool"),
      SdkMessages.assistant(uuid, [SdkMessages.thinking("Pondering"), SdkMessages.text("Hello!")], "claude-opus-5"),
      SdkMessages.success("s-2", "Hello!")
    ]);

    await TurnFeed.consume(turn, query);

    const texts = listener.details.filter(t => t.providerItemId === "s-2:stream1:1");
    Assert.isTrue(texts.length >= 2, String(texts.length));
    Assert.areEqual("Hello!", texts[texts.length - 1]?.text);
    Assert.areEqual("Hello", texts[texts.length - 2]?.text);
    const reasoning = listener.details.filter(t => t.providerItemId === "s-2:stream1:0");
    Assert.areEqual("Pondering", reasoning[reasoning.length - 1]?.text);
    Assert.isFalse(listener.details.some(t => t.text.includes("ignored")));
    Assert.areEqual(TurnOutcome.Completed, turn.toResult().outcome);
  }

  @TestMethod
  public async reportsTheSessionBlocksAndResult(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, "s-1", new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [
        SdkMessages.text("Hello"),
        SdkMessages.text("  "),
        SdkMessages.thinking("Pondering"),
        SdkMessages.thinking(""),
        SdkMessages.toolUse("tu-1", "Bash", { command: "ls -la" }),
        SdkMessages.toolUse("tu-2", "Edit", { file_path: "a.ts", old: "x" }),
        SdkMessages.toolUse("tu-3", "Read", { a: 1, b: 2, c: 3, d: 4, e: 5 }),
        SdkMessages.toolUse("tu-4", "Glob", {}),
        SdkMessages.toolUse("tu-5", "Custom", "raw")
      ], "claude-sonnet-5"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("child")], "claude-sonnet-5", "tu-1"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("switched")], "claude-opus-5"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [
        SdkMessages.toolResult("tu-1", "l\0i\0s\0t\0i\0n\0g\0"),
        SdkMessages.toolResult("tu-2", [SdkMessages.textParam("part one"), SdkMessages.imageParam(), SdkMessages.textParam("part two")], true),
        SdkMessages.toolResult("tu-3", undefined),
        SdkMessages.toolResult("tu-4", "   ", true),
        SdkMessages.textParam("plain user text")
      ]),
      SdkMessages.user("55555555-5555-5555-5555-555555555555", "typed by hand"),
      SdkMessages.user("66666666-6666-6666-6666-666666666666", [SdkMessages.toolResult("tu-9", "child result")], "tu-1"),
      SdkMessages.user(undefined, "no entry id"),
      SdkMessages.status("s-1"),
      SdkMessages.thinkingTokens("s-1", 20),
      SdkMessages.thinkingTokens("s-1", 40),
      SdkMessages.success("s-1", "All done")
    ]);
    query.accountInfoResult = { email: "a@b.c", organization: "Org", subscriptionType: "max" };

    await TurnFeed.consume(turn, query);
    const result = turn.toResult();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("s-1", result.nativeSessionId);
    Assert.areEqual("55555555-5555-5555-5555-555555555555", result.nativeTurnId);
    Assert.areEqual("claude-opus-5", turn.observed.model);
    Assert.areEqual("claude-opus-5", result.observed.model);
    Assert.areEqual("high", result.observed.effort);
    Assert.areEqual("2.1.205", result.observed.harnessVersion);
    Assert.areEqual(0, query.accountInfoReads);
    Assert.isFalse(Object.hasOwn(result.observed.toJson(), "identity"));
    Assert.isFalse(JSON.stringify(listener.observations.map(t => t.toJson())).includes("a@b.c"));
    Assert.areEqual("s-1", listener.starts[0]?.nativeSessionId);
    Assert.isTrue(listener.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual(2, listener.observations.length);
    Assert.areEqual(2, listener.thinking);
    const expectedTexts = [
      "Hello", "Pondering", "Bash: ls -la", "Edit: a.ts", "Read (a: 1, b: 2, c: 3, d: 4, …)",
      "Glob", "Custom", "switched", "listing", "part one\n\npart two", "", ""
    ];
    Assert.areEqual(expectedTexts.join("|"), listener.texts.join("|"));
    Assert.areEqual(DetailKind.Reasoning, listener.details[1]?.kind);
    Assert.areEqual(DetailKind.Command, listener.details[2]?.kind);
    Assert.areEqual("11111111-1111-1111-1111-111111111111:4", listener.details[2]?.providerItemId);
    Assert.areEqual("{\"tool\":\"Bash\",\"input\":{\"command\":\"ls -la\"},\"toolUseId\":\"tu-1\",\"title\":\"Listed the folder\",\"writes\":[],"
      + "\"unnamedWrites\":[],\"outputWrites\":[],\"shellCommand\":\"ls -la\",\"shellLanguage\":\"bash\"}", JSON.stringify(listener.details[2]?.payload));
    Assert.areEqual(DetailKind.FileChange, listener.details[3]?.kind);
    Assert.areEqual(DetailKind.Note, listener.details[4]?.kind);
    Assert.areEqual("{\"toolUseId\":\"tu-1\",\"isError\":false}", JSON.stringify(listener.details[8]?.payload));
    Assert.areEqual("{\"toolUseId\":\"tu-2\",\"isError\":true}", JSON.stringify(listener.details[9]?.payload));
    Assert.areEqual("44444444-4444-4444-4444-444444444444:1", listener.details[9]?.providerItemId);
    Assert.areEqual("{\"toolUseId\":\"tu-3\",\"isError\":false}", JSON.stringify(listener.details[10]?.payload));
    Assert.areEqual("{\"toolUseId\":\"tu-4\",\"isError\":true}", JSON.stringify(listener.details[11]?.payload));
  }

  @TestMethod
  public async titlesACommandByItsDescriptionElseByItsShellsRules(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, "s-1", new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [
        SdkMessages.toolUse("tu-1", "Bash", { command: "rg -n foo src", description: "  Find foo  " }),
        SdkMessages.toolUse("tu-2", "Bash", { command: "rg -n foo src", description: " " }),
        SdkMessages.toolUse("tu-3", "PowerShell", { command: "Get-Content a.ts" }),
        SdkMessages.toolUse("tu-4", "Bash", { command: "Get-Content a.ts" }),
        SdkMessages.toolUse("tu-5", "Bash", { command: "npm test", description: 3 })
      ], "claude-sonnet-5"),
      SdkMessages.success("s-1", "All done")
    ]);

    await TurnFeed.consume(turn, query);

    const titles = listener.details.filter(t => t.kind === DetailKind.Command).map(t => (t.payload as { title?: string } | null)?.title ?? "-");
    Assert.areEqual("Find foo|Searched for foo in src|Read a.ts|-|-", titles.join("|"));
  }

  @TestMethod
  public async givesACommandItsShellCommandAndItsToolsLanguage(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, "s-1", new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [
        SdkMessages.toolUse("tu-1", "Bash", { command: "ls -la" }),
        SdkMessages.toolUse("tu-2", "PowerShell", { command: "Get-ChildItem" })
      ], "claude-sonnet-5"),
      SdkMessages.success("s-1", "All done")
    ]);

    await TurnFeed.consume(turn, query);

    const shells = listener.details.filter(t => t.kind === DetailKind.Command)
      .map(t => ["shellCommand", "shellLanguage", "shellOutput"].map(field => UsageValues.fieldOf(t.payload, field) ?? null));
    Assert.areEqual(JSON.stringify([["ls -la", "bash", null], ["Get-ChildItem", "powershell", null]]), JSON.stringify(shells));
  }

  @TestMethod
  public async namesTheLanguageOfTheFileItsReadToolReadsAndMarksItsOutputNumbered(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, "s-1", new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [
        SdkMessages.toolUse("tu-1", "Read", { file_path: "src/a.ts", offset: 10 }),
        SdkMessages.toolUse("tu-2", "Read", { file_path: "Makefile" }),
        SdkMessages.toolUse("tu-3", "Read", {}),
        SdkMessages.toolUse("tu-4", "Glob", { file_path: "src/a.ts" })
      ], "claude-sonnet-5"),
      SdkMessages.success("s-1", "All done")
    ]);

    await TurnFeed.consume(turn, query);

    const reads = listener.details.filter(t => Object.isString(UsageValues.fieldOf(t.payload, "tool")))
      .map(t => ["readOutputLanguage", "readOutputNumbered"].map(field => UsageValues.fieldOf(t.payload, field) ?? null));
    Assert.areEqual(JSON.stringify([["ts", true], [null, null], [null, null], [null, null]]), JSON.stringify(reads));
  }

  @TestMethod
  public async namesTheFilesACommandWritesInItsToolsShell(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, "s-1", new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [
        SdkMessages.toolUse("tu-1", "Bash", { command: "cd /tmp && echo hi > a.txt && python gen.py" }),
        SdkMessages.toolUse("tu-2", "PowerShell", { command: "'hi' | Set-Content C:\\t\\b.txt" }),
        SdkMessages.toolUse("tu-3", "Bash", { command: "echo 'open" }),
        SdkMessages.toolUse("tu-4", "PowerShell", { command: "npm test | Tee-Object -FilePath logs\\test.log" }),
        SdkMessages.toolUse("tu-5", "Bash", { command: "npx prettier -w a.ts &> fmt.log" })
      ], "claude-sonnet-5"),
      SdkMessages.success("s-1", "All done")
    ]);

    await TurnFeed.consume(turn, query);

    const writes = listener.details.filter(t => t.kind === DetailKind.Command).map(t => ["writes", "unnamedWrites", "outputWrites"].map(name => {
      const value = UsageValues.fieldOf(t.payload, name);
      return Array.isArray(value) ? value.join(",") : "-";
    }).join(":"));
    Assert.areEqual("/tmp/a.txt:/tmp:|C:\\t\\b.txt::|-:-:-|logs\\test.log:.:logs\\test.log|fmt.log:.:fmt.log", writes.join("|"));
  }

  @TestMethod
  public async reportsACompactionsStartAndItsEndOnceEachWhateverOtherStatusComes(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 60_000));

    await TurnFeed.consume(turn, new FakeClaudeQuery([
      SdkMessages.init("s-5", "none", null, []),
      SdkMessages.status("s-5", "requesting"),
      SdkMessages.status("s-5"),
      SdkMessages.status("s-5"),
      SdkMessages.status("s-5", null),
      SdkMessages.status("s-5", "requesting")
    ]));

    Assert.areEqual("true,false", listener.compactions.join(","));
  }

  @TestMethod
  public async showsACompactionAfterTheTextBeforeItAndFailsATurnWhosePromptNoLongerFits(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 60_000));
    const errorListener = new RecordingTurnListener();
    const errorTurn = new ClaudeTurn(errorListener, null, new DeltaStream(errorListener, 60_000));
    const message = "99999999-9999-9999-9999-999999999999";
    const boundary = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

    await TurnFeed.consume(turn, new FakeClaudeQuery([
      SdkMessages.init("s-5", "none", null, []),
      SdkMessages.messageStart("s-5", message),
      SdkMessages.textDelta("s-5", message, 0, "Before"),
      SdkMessages.compactBoundary("s-5", boundary),
      SdkMessages.promptTooLong("s-5", false)
    ]));
    await TurnFeed.consume(errorTurn, new FakeClaudeQuery([SdkMessages.promptTooLong("s-6", true)]));
    const shown = listener.details.filter(t => t.kind !== DetailKind.Note || t.providerItemId === boundary);

    Assert.areEqual(JSON.stringify(["Before", "Claude Code compacted its context."]), JSON.stringify(shown.slice(-2).map(t => t.text)));
    Assert.areEqual(DetailKind.Note, shown.at(-1)?.kind);
    Assert.areEqual(JSON.stringify({ [CoreResources.compactionField]: true }), JSON.stringify(shown.at(-1)?.payload));
    Assert.areEqual(TurnOutcome.Failed, turn.toResult().outcome);
    Assert.areEqual("Claude Code's context is full. Send /compact to compact it, then retry.", turn.toResult().error);
    Assert.areEqual("s-5", turn.toResult().nativeSessionId);
    Assert.areEqual("Claude Code's context is full. Send /compact to compact it, then retry.", errorTurn.toResult().error);
  }

  @TestMethod
  public async takesTheEffortFromClaudeCodesAppliedSettingsOnlyWhenTheInitMessageNamesNone(): Promise<void> {
    const run = async (reported: EffortLevel | null, settings: { applied?: { effort?: unknown } }, failure: Error | null = null, thrown: Error | null = null): Promise<[string | null, number]> => {
      const listener = new RecordingTurnListener();
      const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
      const query = new FakeClaudeQuery([SdkMessages.init("s-6", "none", reported, []), SdkMessages.success("s-6", "ok")]);
      query.settingsResult = settings;
      query.settingsFailure = failure;
      query.settingsThrow = thrown;
      await TurnFeed.consume(turn, query);
      Assert.areEqual(TurnOutcome.Completed, turn.toResult().outcome);
      return [turn.toResult().observed.effort, query.settingsCount];
    };

    Assert.areEqual(JSON.stringify(["xhigh", 1]), JSON.stringify(await run(null, { applied: { effort: "xhigh" } })));
    Assert.areEqual(JSON.stringify(["high", 0]), JSON.stringify(await run("high", { applied: { effort: "low" } })));
    Assert.areEqual(JSON.stringify([null, 1]), JSON.stringify(await run(null, { applied: { effort: 3 } })));
    Assert.areEqual(JSON.stringify([null, 1]), JSON.stringify(await run(null, {})));
    Assert.areEqual(JSON.stringify([null, 1]), JSON.stringify(await run(null, { applied: { effort: "high" } }, new Error("unsupported"))));
    Assert.areEqual(JSON.stringify([null, 1]), JSON.stringify(await run(null, { applied: { effort: "high" } }, null, new Error("not a function"))));
  }

  @TestMethod
  public async saysInPlainWordsThatAReplyReachedItsStepLimitAndOffersToRaiseItButNotOnAStoppedReplyOrAnotherFailure(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turnOf = (): ClaudeTurn => new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined, 400);
    const [reached, stopped, failed] = [turnOf(), turnOf(), turnOf()];
    const limited = (): FakeClaudeQuery => new FakeClaudeQuery([SdkMessages.init("s-3", "none", null, []),
      SdkMessages.failure("s-3", "error_max_turns", ["Reached maximum number of turns (400)"])]);
    stopped.markInterrupted();

    await TurnFeed.consume(reached, limited());
    await TurnFeed.consume(stopped, limited());
    await TurnFeed.consume(failed, new FakeClaudeQuery([SdkMessages.init("s-3", "none", null, []), SdkMessages.failure("s-3", "error_during_execution", ["a"])]));
    const results = [reached, stopped, failed].map(t => t.toResult());

    Assert.areEqual(JSON.stringify([[TurnOutcome.Failed, Resources.formatStepLimitReached(Resources.claudeDisplayName, 400), ReplyAction.RaiseStepLimit],
      [TurnOutcome.Interrupted, null, null], [TurnOutcome.Failed, "error_during_execution: a", null]]),
    JSON.stringify(results.map(t => [t.outcome, t.error, t.action])));
  }

  @TestMethod
  public async runsOnAnApiKeyWithoutReadingTheAccountOrASessionNote(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-2", "user", null, [{ name: "srv", status: "connected" }, { name: "other", status: "failed" }]),
      SdkMessages.user(undefined, [SdkMessages.toolResult("tu-1", "no uuid")]),
      SdkMessages.failure("s-2", "error_max_turns", ["a", "b"])
    ]);
    query.accountInfoFailure = new Error("nope");

    await TurnFeed.consume(turn, query);
    const result = turn.toResult();

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual("error_max_turns: a; b", result.error);
    Assert.isNull(result.observed.effort);
    Assert.areEqual(0, query.accountInfoReads);
    Assert.isFalse(listener.starts[0]?.resumedNativeSession ?? true);
    Assert.areEqual(JSON.stringify(["no uuid"]), JSON.stringify(listener.texts));
    Assert.isNull(listener.details[0]?.providerItemId);
  }

  @TestMethod
  public async failsAtOnceNamingTheKeysLabelOnClaudeCodesFirstRefusedRetryWithAnApiKeyAndStopsItsRetries(): Promise<void> {
    const keyedListener = new RecordingTurnListener();
    const keyed = new ClaudeTurn(keyedListener, null, new DeltaStream(keyedListener, 1), null, undefined, undefined, undefined, undefined, null, null,
      Resources.claudeDisplayName, new TerminalSecrets(), "Work key");
    const keyedQuery = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.retry("s-1", 1, 401, "authentication_failed"),
      SdkMessages.failure("s-1", "error_during_execution", [])]);
    const endedListener = new RecordingTurnListener();
    const ended = new ClaudeTurn(endedListener, null, new DeltaStream(endedListener, 1), null, undefined, undefined, undefined, undefined, null, null,
      Resources.claudeDisplayName, new TerminalSecrets(), "Work key");
    const endedQuery = new FakeClaudeQuery([SdkMessages.retry("s-2", 1, null, "authentication_failed"),
      SdkMessages.failure("s-2", "error_during_execution", [])]);
    endedQuery.interruptFailure = new Error("Claude Code already ended.");

    await TurnFeed.consume(keyed, keyedQuery);
    await TurnFeed.consume(ended, endedQuery);

    const refused = Resources.formatClaudeKeyRefused("Work key");
    Assert.areEqual(JSON.stringify([[TurnOutcome.Failed, refused, 1], [TurnOutcome.Failed, refused, 0]]),
      JSON.stringify([[keyed.outcome, keyed.toResult().error, keyedQuery.interruptCount], [ended.outcome, ended.toResult().error, endedQuery.interruptCount]]));
    Assert.areEqual(0, keyedListener.retries.length + endedListener.retries.length);
  }

  @TestMethod
  public async failsAModelServersRefusalAtOnceNamingTheServerEvenWhenTheProviderHasAKey(): Promise<void> {
    const retriedListener = new RecordingTurnListener();
    const retried = new ClaudeTurn(retriedListener, null, new DeltaStream(retriedListener, 1), null, undefined, undefined, undefined, undefined, null,
      null, Resources.claudeDisplayName, new TerminalSecrets(), null, "http://127.0.0.1:11434");
    const retriedQuery = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.retry("s-1", 1, 401, "authentication_failed"),
      SdkMessages.failure("s-1", "error_during_execution", [])]);
    const answeredListener = new RecordingTurnListener();
    const answered = new ClaudeTurn(answeredListener, null, new DeltaStream(answeredListener, 1), null, undefined, undefined, undefined, undefined, null,
      null, Resources.claudeDisplayName, new TerminalSecrets(), "Work key", "http://127.0.0.1:11434");

    await TurnFeed.consume(retried, retriedQuery);
    await TurnFeed.consume(answered, new FakeClaudeQuery([SdkMessages.refused("00000000-0000-0000-0000-000000000001", "Invalid API key"),
      SdkMessages.erroredSuccess("s-2", "Invalid API key")]));

    const refused = Resources.formatClaudeServerRefused("http://127.0.0.1:11434");
    Assert.areEqual(JSON.stringify([[TurnOutcome.Failed, refused, 1], [TurnOutcome.Failed, refused]]),
      JSON.stringify([[retried.outcome, retried.toResult().error, retriedQuery.interruptCount], [answered.outcome, answered.toResult().error]]));
    Assert.areEqual(0, retriedListener.retries.length);
  }

  @TestMethod
  public async showsAnUnauthorizedRetryAsARetryWithASubscriptionSignInSinceClaudeCodeMayBeRefreshingItsToken(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.retry("s-1", 1, 401, "authentication_failed"),
      SdkMessages.assistant("00000000-0000-0000-0000-000000000001", [SdkMessages.text("Done")], "claude-sonnet-4-5"), SdkMessages.success("s-1", "Done")]);

    await TurnFeed.consume(turn, query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 0, ["1 of 10", "ended"]]), JSON.stringify([turn.outcome, query.interruptCount,
      listener.retries.map(t => Object.isNull(t) ? "ended" : `${t.attempt} of ${t.maximum}`)]));
  }

  @TestMethod
  public async failsAtTheSecondUnauthorizedRetryWithASubscriptionSignInAndOffersTheSignIn(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.retry("s-1", 1, 401, "authentication_failed"),
      SdkMessages.retry("s-1", 2, 401, "authentication_failed"), SdkMessages.failure("s-1", "error_during_execution", [])]);

    await TurnFeed.consume(turn, query);

    const result = turn.toResult();
    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeSignInRefused, ReplyAction.SignIn, 1]),
      JSON.stringify([result.outcome, result.error, result.action, query.interruptCount]));
  }

  @TestMethod
  public async failsOnARefusalAnAssistantMessageReportsAndOnASucceededResultThatSaysItIsAnError(): Promise<void> {
    const refusedListener = new RecordingTurnListener();
    const refused = new ClaudeTurn(refusedListener, null, new DeltaStream(refusedListener, 1), null, undefined, undefined, undefined, undefined, null, null,
      Resources.claudeDisplayName, new TerminalSecrets(), "Work key");
    const signedInListener = new RecordingTurnListener();
    const signedIn = new ClaudeTurn(signedInListener, null, new DeltaStream(signedInListener, 1));
    const erroredListener = new RecordingTurnListener();
    const errored = new ClaudeTurn(erroredListener, null, new DeltaStream(erroredListener, 1));
    const blankListener = new RecordingTurnListener();
    const blank = new ClaudeTurn(blankListener, null, new DeltaStream(blankListener, 1));

    await TurnFeed.consume(refused, new FakeClaudeQuery([SdkMessages.refused("00000000-0000-0000-0000-000000000001", "Invalid API key"),
      SdkMessages.erroredSuccess("s-1", "Invalid API key")]));
    await TurnFeed.consume(signedIn, new FakeClaudeQuery([SdkMessages.refused("00000000-0000-0000-0000-000000000002", "OAuth token expired"),
      SdkMessages.erroredSuccess("s-4", "OAuth token expired")]));
    await TurnFeed.consume(errored, new FakeClaudeQuery([SdkMessages.erroredSuccess("s-2", "API Error: 500 Internal server error")]));
    await TurnFeed.consume(blank, new FakeClaudeQuery([SdkMessages.erroredSuccess("s-3", " ")]));

    Assert.areEqual(JSON.stringify([[TurnOutcome.Failed, Resources.formatClaudeKeyRefused("Work key")], [TurnOutcome.Failed, Resources.claudeSignInRefused],
      [TurnOutcome.Failed, "API Error: 500 Internal server error"], [TurnOutcome.Failed, Resources.claudeNoResult]]),
      JSON.stringify([refused, signedIn, errored, blank].map(t => [t.outcome, t.toResult().error])));
  }

  @TestMethod
  public async reportsEachOtherRetryWithAValidAttemptAndItsReasonAndEndsItOnceTheTurnGoesOnOrEnds(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.retry("s-1", 1, 429, "rate_limit"),
      SdkMessages.retry("s-1", 2, null, "unknown"),
      SdkMessages.assistant("00000000-0000-0000-0000-000000000001", [SdkMessages.text("Done")], "claude-sonnet-4-5"), SdkMessages.success("s-1", "Done")]);
    const endedListener = new RecordingTurnListener();
    const ended = new ClaudeTurn(endedListener, null, new DeltaStream(endedListener, 1));

    await TurnFeed.consume(turn, query);
    await TurnFeed.consume(ended, new FakeClaudeQuery([SdkMessages.retry("s-2", 0, 500, "unknown"), SdkMessages.retry("s-2", 11, 500, "unknown"),
      SdkMessages.retry("s-2", 1, 529, "overloaded"), SdkMessages.failure("s-2", "error_during_execution", [])]));

    Assert.areEqual(JSON.stringify([["1 of 10 HTTP 429: rate limit", "2 of 10 No response", "ended"], ["1 of 10 HTTP 529: overloaded", "ended"]]),
      JSON.stringify([listener.retries, endedListener.retries].map(t => t.map(u => Object.isNull(u) ? "ended" : `${u.attempt} of ${u.maximum} ${u.reason}`))));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 0]), JSON.stringify([turn.outcome, query.interruptCount]));
  }

  @TestMethod
  public async handlesInterruptionsAndMissingResults(): Promise<void> {
    const silentListener = new RecordingTurnListener();
    const silent = new ClaudeTurn(silentListener, null, new DeltaStream(silentListener, 1));
    const interruptedListener = new RecordingTurnListener();
    const interrupted = new ClaudeTurn(interruptedListener, null, new DeltaStream(interruptedListener, 1));
    const explicitListener = new RecordingTurnListener();
    const explicit = new ClaudeTurn(explicitListener, null, new DeltaStream(explicitListener, 1));
    const untouchedListener = new RecordingTurnListener();
    const untouched = new ClaudeTurn(untouchedListener, null, new DeltaStream(untouchedListener, 1));

    await TurnFeed.consume(silent, new FakeClaudeQuery([SdkMessages.init("s-3", "none", null, [])]));
    interrupted.markInterrupted();
    await TurnFeed.consume(interrupted, new FakeClaudeQuery([SdkMessages.failure("s-4", "error_during_execution", [])]));
    interrupted.fail("ignored");
    explicit.fail("exploded");

    Assert.areEqual(TurnOutcome.Failed, silent.outcome);
    Assert.areEqual("Claude Code ended without a result message.", silent.toResult().error);
    Assert.isNull(silent.toResult().nativeTurnId);
    Assert.areEqual(TurnOutcome.Interrupted, interrupted.outcome);
    Assert.isTrue(interrupted.isInterrupted);
    Assert.isNull(interrupted.toResult().error);
    Assert.areEqual(0, interruptedListener.details.length);
    Assert.areEqual("exploded", explicit.toResult().error);
    Assert.areEqual(TurnOutcome.Failed, untouched.toResult().outcome);
    Assert.areEqual("Claude Code ended without a result message.", untouched.toResult().error);
    Assert.isNull(untouched.sessionId);
  }

  @TestMethod
  public async showsExitPlanModesPlanAsTheReplysPlanTextNeverAsAStepAndMarksItApprovedAndLeavesPlanOnlyWhenThePersonAllowedItAndItRan(): Promise<void> {
    const listener = new RecordingTurnListener();
    let left = 0;
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, undefined, undefined, undefined, undefined, () => {
      left += 1;
      return Promise.resolve(null);
    });
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-8", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Move the cache\n1. Read it" })],
        "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "The user doesn't want to proceed with this tool use.", true)]),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "ExitPlanMode", { plan: "## Move the cache, then test" }),
        SdkMessages.toolUse("tu-3", "ExitPlanMode", { plan: " " })], "claude-opus-5"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "User has approved your plan.")]),
      SdkMessages.assistant("55555555-5555-5555-5555-555555555555", [SdkMessages.toolUse("tu-4", "ExitPlanMode", { plan: "# Skip asking" })], "claude-opus-5"),
      SdkMessages.user("66666666-6666-6666-6666-666666666666", [SdkMessages.toolResult("tu-4", "User has approved your plan.")]),
      SdkMessages.success("s-8", "Done.")
    ]);
    listener.defaultDecision = "allow";

    const asked = await turn.decide("ExitPlanMode", { plan: "## Move the cache, then test" }, new AbortController().signal, "tu-2");
    await TurnFeed.consume(turn, query);

    const plans = listener.details.filter(t => t.kind === DetailKind.Plan);
    Assert.areEqual("Move the cache|# Move the cache\n1. Read it|false,Move the cache, then test|## Move the cache, then test|false,"
      + "Move the cache, then test|## Move the cache, then test|true,Skip asking|# Skip asking|false",
      plans.map(t => `${t.text}|${ReplyPlan.fromJson(t.payload).text}|${ReplyPlan.fromJson(t.payload).approved}`).join(","));
    Assert.isTrue(plans.every(t => t.providerItemId === Resources.planTextDetailId));
    Assert.isFalse(listener.details.some(t => /"toolUseId":"tu-\d"/u.test(JSON.stringify(t.payload))));
    Assert.areEqual("allow:1:ExitPlanMode", `${asked.behavior}:${listener.asks.length}:${listener.asks[0]?.nativeKind}`);
    Assert.areEqual(1, left);
  }

  @TestMethod
  public async staysInPlanModeWhenTheListenerRefusesToLeaveItRightBeforeTheSwitchAfterThePersonApprovedThePlan(): Promise<void> {
    const seen: string[] = [];
    for (const leaves of [true, false]) {
      const listener = new RecordingTurnListener();
      listener.leavesPlan = leaves;
      let left = 0;
      const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, undefined, undefined, undefined, undefined, () => {
        left++;
        return Promise.resolve(null);
      });
      const query = new FakeClaudeQuery([
        SdkMessages.init("s-8", "none", null, []),
        SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Move the cache" })],
          "claude-opus-5"),
        SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
        SdkMessages.success("s-8", "Done.")
      ]);
      listener.defaultDecision = "allow";

      await turn.decide("ExitPlanMode", { plan: "# Move the cache" }, new AbortController().signal, "tu-1");
      await TurnFeed.consume(turn, query);

      const plans = listener.details.filter(t => t.kind === DetailKind.Plan).map(t => ReplyPlan.fromJson(t.payload));
      Assert.isTrue(plans.every(t => t.text === "# Move the cache"));
      seen.push(`${String(leaves)}:${String(listener.planLeavings)}:${String(left)}:${String(listener.planLefts)}:${plans.map(t => t.approved ? "approved" : t.rejected ? "kept" : "asked").join("-")}`);
    }

    Assert.areEqual("true:1:1:1:asked-approved,false:1:0:0:asked-approved-kept", seen.join(","));
  }

  @TestMethod
  public async confirmsLeavingThePlanAtOnceForATurnThatHasNoPlanModeToLeave(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null);
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-8", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Move the cache" })],
        "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-8", "Done.")
    ]);
    listener.defaultDecision = "allow";

    await turn.decide("ExitPlanMode", { plan: "# Move the cache" }, new AbortController().signal, "tu-1");
    await TurnFeed.consume(turn, query);

    Assert.areEqual("1 1", `${String(listener.planLeavings)} ${String(listener.planLefts)}`);
  }

  @TestMethod
  public async notesThatClaudeCodeKeptItsPlanModeWhenLeavingItFailsAfterThePersonApprovedThePlan(): Promise<void> {
    const listener = new RecordingTurnListener();
    let failure: Promise<string | null> = Promise.resolve(null);
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, undefined, undefined, undefined, undefined,
      () => failure = Promise.reject(new Error("Claude Code isn't reading input.")));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-8", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Move the cache" })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-8", "Done.")
    ]);
    listener.defaultDecision = "allow";

    await turn.decide("ExitPlanMode", { plan: "# Move the cache" }, new AbortController().signal, "tu-1");
    await TurnFeed.consume(turn, query);
    await failure.catch(() => undefined);

    Assert.isTrue(listener.details.some(t => t.kind === DetailKind.Plan && ReplyPlan.fromJson(t.payload).approved));
    Assert.areEqual(0, listener.planLefts);
    Assert.areEqual("Claude Code couldn't leave its plan mode once the plan was approved: Claude Code isn't reading input.",
      listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  public async notesThatClaudeCodeKeptItsPlanModeWhenLeavingItDoesntAnswerWithinTheRequestTime(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, undefined, 5, undefined, undefined, () => new Promise<string | null>(() => undefined));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-8", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Move the cache" })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-8", "Done.")
    ]);
    listener.defaultDecision = "allow";

    await turn.decide("ExitPlanMode", { plan: "# Move the cache" }, new AbortController().signal, "tu-1");
    await TurnFeed.consume(turn, query);

    Assert.areEqual("Claude Code couldn't leave its plan mode once the plan was approved: it didn't answer within 0.005 s.",
      listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  public async asksToApproveExitPlanModesPlanAsAPlanAndAsksAboutOneWithoutAPlanAsAnyTool(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.defaultDecision = "allow";
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const plan = "# Move the cache\n\n1. Move it.";
    const ask = (input: Record<string, unknown>, subAgent: string | null = null, reason: string | null = null): Promise<unknown> =>
      turn.decide("ExitPlanMode", input, new AbortController().signal, "tu-1", subAgent, null, reason);

    const answered = await ask({ plan, planFilePath: "/plans/a.md" });
    await ask({ plan, allowedPrompts: ["run tests"] }, "Explorer", "To go on");
    await ask({ plan: " " });

    const [own, further, blank] = listener.asks;
    Assert.areEqual(JSON.stringify({ behavior: "allow", updatedInput: { plan, planFilePath: "/plans/a.md" } }), JSON.stringify(answered));
    Assert.areEqual("Plan ExitPlanMode Move the cache false", [own?.kind, own?.nativeKind, own?.summary, own?.isSummaryWhole].join(" "));
    Assert.areEqual(JSON.stringify({ plan }), JSON.stringify(own?.payload));
    Assert.areEqual("allow=Approve plan:Approved,deny=Keep planning:Denied", own?.options.map(t => `${t.id}=${t.label}:${t.outcome}`).join(","));
    Assert.areEqual(JSON.stringify({ plan, input: { allowedPrompts: ["run tests"] }, subAgent: "Explorer", askReason: "To go on" }), JSON.stringify(further?.payload));
    Assert.areEqual(JSON.stringify([ApprovalKind.Tool, { tool: "ExitPlanMode", input: { plan: " " } }]), JSON.stringify([blank?.kind, blank?.payload]));
  }

  @TestMethod
  public async sendsExitPlanModesPlanAgainAsRefusedOnlyWhenThePersonDeniesIt(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-9", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Move the cache" })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Denied by the TeamRun user.", true)]),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "ExitPlanMode", { plan: "# Move it later" })], "claude-opus-5"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "The tool failed.", true)]),
      SdkMessages.success("s-9", "Done.")
    ]);
    listener.decisions.push("deny", "cancel");

    const denied = await turn.decide("ExitPlanMode", { plan: "# Move the cache" }, new AbortController().signal, "tu-1");
    const cancelled = await turn.decide("ExitPlanMode", { plan: "# Move it later" }, new AbortController().signal, "tu-2");
    await TurnFeed.consume(turn, query);

    const plans = listener.details.filter(t => t.kind === DetailKind.Plan).map(t => ReplyPlan.fromJson(t.payload));
    Assert.areEqual("deny:deny", `${denied.behavior}:${cancelled.behavior}`);
    Assert.areEqual("Move the cache:false,Move the cache:true,Move it later:false", plans.map(t => `${t.title}:${t.rejected}`).join(","));
    Assert.isFalse(plans.some(t => t.approved));
    Assert.isTrue(listener.details.filter(t => t.kind === DetailKind.Plan).every(t => t.providerItemId === Resources.planTextDetailId));
  }

  @TestMethod
  public async carriesAnEditResultsPatchWithItsRealLineNumbersOnTheResultStepAndNoPatchOnAResultWithoutOne(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-8", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "Edit", { file_path: "a.ts", old_string: "one", new_string: "uno" }),
        SdkMessages.toolUse("tu-2", "Bash", { command: "ls" })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "The file a.ts has been updated.")], null,
        { filePath: "a.ts", structuredPatch: [{ oldStart: 40, oldLines: 1, newStart: 40, newLines: 1, lines: ["-one", "+uno"] }] }),
      SdkMessages.user("33333333-3333-3333-3333-333333333333", [SdkMessages.toolResult("tu-2", "a.ts")], null, { stdout: "a.ts" }),
      SdkMessages.success("s-8", "Done.")
    ]);

    await TurnFeed.consume(turn, query);

    const results = listener.details.filter(t => t.kind === DetailKind.Note && JSON.stringify(t.payload).includes("\"toolUseId\""));
    Assert.areEqual("tu-1:@@ -40,1 +40,1 @@\n-one\n+uno,tu-2:none", results.map(t => JsonReader.fromValue(t.payload))
      .map(t => `${t.readString("toolUseId")}:${t.hasField("patch") ? t.readString("patch") : "none"}`).join(","));
  }

  @TestMethod
  public async showsTheToDoToolsAsTheReplysPlanNeverAsStepsAndAllowsThemWithoutAsking(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const created = SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Task #1 created successfully: Fix the bug")]);
    created.tool_use_result = { task: { id: "1", subject: "Fix the bug" } };
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-7", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "TaskCreate", { subject: "Fix the bug", activeForm: "Fixing the bug" })],
        "claude-opus-5"),
      created,
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "TaskUpdate", { taskId: "1", status: "in_progress" }),
        SdkMessages.toolUse("tu-3", "Bash", { command: "ls" })], "claude-opus-5"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "Updated task #1 status"), SdkMessages.toolResult("tu-3", "a.ts")]),
      SdkMessages.success("s-7", "Done.")
    ]);

    await TurnFeed.consume(turn, query);
    const allowed = await turn.decide("TaskUpdate", { taskId: "1", status: "completed" }, new AbortController().signal, "tu-4");

    const plans = listener.details.filter(t => t.kind === DetailKind.Plan);
    Assert.areEqual("Plan, 0 of 1 done,Plan, 0 of 1 done", plans.map(t => t.text).join(","));
    Assert.areEqual("InProgress:Fixing the bug", plans.map(t => ReplyPlan.fromJson(t.payload).steps.map(u => `${u.status}:${String(u.activeText)}`).join()).at(-1));
    Assert.isTrue(plans.every(t => t.providerItemId === Resources.planDetailId));
    Assert.areEqual("tu-3,tu-3", listener.details.map(t => JSON.stringify(t.payload).match(/"toolUseId":"(tu-\d)"/)?.[1]).filter(t => t !== undefined).join(","));
    Assert.areEqual("allow:0", `${allowed.behavior}:${listener.asks.length}`);
  }

  @TestMethod
  public async masksAWritesKeysFromItsToolUseWhenAnEarlierTurnsReportSaidItsTerminalWaitedForASecret(): Promise<void> {
    const listener = new RecordingTurnListener();
    const secrets = new TerminalSecrets();
    const read = SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Password:")]);
    read.tool_use_result = { content: [{ type: "text", text: "Password:" }], structuredContent: { terminal_id: "t1", is_awaiting_secret: true } };
    await TurnFeed.consume(ClaudeTurnTests.sharing(listener, secrets), new FakeClaudeQuery([
      SdkMessages.init("s-9", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "mcp__teamrun__terminal_read", { terminal_id: "t1" })],
        "claude-opus-5"),
      read,
      SdkMessages.success("s-9", "Done.")
    ]));
    const sent = SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "Sent the keys to terminal t1.")]);
    sent.tool_use_result = { content: [{ type: "text", text: "Sent the keys to terminal t1." }], structuredContent: { terminal_id: "t1", shell_name: "Bash" } };

    await TurnFeed.consume(ClaudeTurnTests.sharing(listener, secrets), new FakeClaudeQuery([
      SdkMessages.init("s-9", "none", null, []),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "mcp__teamrun__terminal_write",
        { terminal_id: "t1", keys: "hunter2\r", explanation: "Sends hunter2" })], "claude-opus-5"),
      sent,
      SdkMessages.success("s-9", "Done.")
    ]));

    const write = listener.details.filter(t => t.providerItemId === "33333333-3333-3333-3333-333333333333:0");
    Assert.areEqual(JSON.stringify([`$ ${CoreResources.maskedSecret}\n`, `$ ${CoreResources.maskedSecret}\n`]), JSON.stringify(write.map(t => t.text)));
    const hidden = { terminal_id: "t1", keys: CoreResources.maskedSecret, explanation: ProtocolResources.hiddenSummary };
    Assert.areEqual(JSON.stringify([hidden, hidden]), JSON.stringify(write.map(t => UsageValues.fieldOf(t.payload, "servedInput"))));
    Assert.isFalse(JSON.stringify(listener.details.map(t => [t.text, t.payload])).includes("hunter2"));
  }

  @TestMethod
  public async keepsTextTypedIntoAPageOnlyInMemoryAndNothingOfAnInputThatIsntTheTools(): Promise<void> {
    const listener = new RecordingTurnListener();
    await TurnFeed.consume(ClaudeTurnTests.sharing(listener, new TerminalSecrets()), new FakeClaudeQuery([
      SdkMessages.init("s-9", "none", null, []),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [
        SdkMessages.toolUse("tu-1", "mcp__teamrun__browser_type", { reference: "e1", text: "hunter2" }),
        SdkMessages.toolUse("tu-2", "mcp__teamrun__browser_type", { reference: "e1", text: "hunter2", also: 1 })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Typed.", false),
        SdkMessages.toolResult("tu-2", "Bad input: hunter2", true)]),
      SdkMessages.success("s-9", "Done.")
    ]));

    const typed = listener.details.filter(t => t.text.startsWith("mcp__teamrun__browser_type"));
    const input = { reference: "e1", text: CoreResources.maskedSecret };
    Assert.areEqual(JSON.stringify([["hunter2", input, "browser_type", input], [null, null, null, null]]), JSON.stringify(typed.map(t =>
      [t.typed, ...["input", "servedTool", "servedInput"].map(field => UsageValues.fieldOf(t.payload, field) ?? null)])));
    Assert.areEqual(JSON.stringify(["Typed.", "The call failed."]),
      JSON.stringify(listener.details.filter(t => Object.isBoolean(UsageValues.fieldOf(t.payload, "isError"))).map(t => t.text)));
    Assert.isFalse(JSON.stringify(listener.details).includes("hunter2"));
  }

  @TestMethod
  public async keepsNoTextTypedOnTheComputerNorTheResultOfItsCall(): Promise<void> {
    const listener = new RecordingTurnListener();
    const text = "hunter&<2>\"'\\é";
    const click = { action: "click", x: 1, y: 2 };
    await TurnFeed.consume(ClaudeTurnTests.sharing(listener, new TerminalSecrets()), new FakeClaudeQuery([
      SdkMessages.init("s-9", "none", null, []),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [
        SdkMessages.toolUse("tu-1", "mcp__teamrun__computer_type", { text, summary: "Types the name" }),
        SdkMessages.toolUse("tu-2", "mcp__teamrun__computer_batch", { actions: [click, { action: "type", text }], summary: "Fills the form" }),
        SdkMessages.toolUse("tu-3", "mcp__teamrun__computer_type", { value: text, summary: "Types the name" })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", `Typed ${text}`, false),
        SdkMessages.toolResult("tu-2", "Denied: 1 of 2 actions ran; action 2 (type) failed: The person didn't allow this input. Nothing was sent.", true),
        SdkMessages.toolResult("tu-3", `Bad input: ${text}`, true)]),
      SdkMessages.success("s-9", "Done.")
    ]));

    const typed = listener.details.filter(t => t.text.startsWith("mcp__teamrun__computer"));
    const type = { text: CoreResources.maskedSecret, summary: "Types the name" };
    const batch = { actions: [click, { action: "type", text: CoreResources.maskedSecret }], summary: "Fills the form" };
    Assert.areEqual(JSON.stringify([[null, type, "computer_type", type], [null, batch, "computer_batch", batch], [null, null, "computer_type", null]]),
      JSON.stringify(typed.map(t => [t.typed, ...["input", "servedTool", "servedInput"].map(field => UsageValues.fieldOf(t.payload, field) ?? null)])));
    Assert.areEqual(JSON.stringify(["The text was typed.", "The batch stopped: the person didn't allow the input.",
      "The call failed, so the text may not have been typed."]),
      JSON.stringify(listener.details.filter(t => Object.isBoolean(UsageValues.fieldOf(t.payload, "isError"))).map(t => t.text)));
    Assert.isFalse(JSON.stringify(listener.details).includes("hunter"));
  }

  @TestMethod
  public async hidesAKeyAcrossTheCutOfATerminalReportAndAKeyThatOnlyDecodingAResultShows(): Promise<void> {
    const value = "placeholder-anthropic-value-0123456789abcdef";
    const tail = value.slice(-20);
    const diagnostics = new ClaudeDiagnostics();
    diagnostics.keep(new SecretMask(value));
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, new ClaudeTasks(), undefined, new ClaudePlan(), new ClaudeSubAgents(),
      null, null, undefined, new TerminalSecrets(), null, null, diagnostics);
    const output = `${"x".repeat(100)}${value}${"y".repeat(Resources.maximumCommandOutputLength - tail.length)}`;
    const ran = SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "done")]);
    ran.tool_use_result = { content: [{ type: "text", text: "done" }],
      structuredContent: { terminal_id: "t1", name: "Build", shell_name: "Bash", status: "Exited", exit_code: 0, output } };
    const encoded = [...value].map(t => `${t}\0`).join("");
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-9", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "mcp__teamrun__terminal_run",
        { terminal_id: "t1", command: "npm run build" }), SdkMessages.toolUse("tu-2", "Read", { file_path: "notes.txt" })], "claude-opus-5"),
      ran,
      SdkMessages.user("33333333-3333-3333-3333-333333333333", [SdkMessages.toolResult("tu-2", `printed ${encoded}`)]),
      SdkMessages.success("s-9", "Done.")
    ]);

    await TurnFeed.consume(turn, query);

    const shown = JSON.stringify(listener.details.map(t => [t.text, t.payload]));
    const run = listener.details.filter(t => t.providerItemId === "11111111-1111-1111-1111-111111111111:0").at(-1);
    const read = listener.details.find(t => t.providerItemId === "33333333-3333-3333-3333-333333333333:0");
    Assert.isFalse(shown.includes(tail), shown);
    const hidden = output.replace(value, Resources.hiddenProcessSecret);
    Assert.areEqual(`$ npm run build\n${Resources.ellipsis}${hidden.slice(-Resources.maximumCommandOutputLength)}\n(exit 0)`, run?.text);
    Assert.areEqual(`printed ${Resources.hiddenProcessSecret}`, read?.text);
  }

  @TestMethod
  public async showsTerminalsRunAndWriteCallsAsCommandStepsSentAgainWithTheirResult(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.decisions.push("deny");
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const ran = SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "ok\n\n\n[Status: Exited. Exit code: 0.]")]);
    ran.tool_use_result = { content: [{ type: "text", text: "ok" }],
      structuredContent: { terminal_id: "t1", title: "bash - project", name: null, shell_name: "Bash", status: "Exited", exit_code: 0, output: "ok\n" } };
    const refused = SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "Denied by the TeamRun user.", true),
      SdkMessages.toolResult("tu-3", "[]")]);
    refused.tool_use_result = [{ type: "text", text: "Denied by the TeamRun user." }];
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-8", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "mcp__teamrun__terminal_run",
        { terminal_id: "t1", command: "npm test" })], "claude-opus-5"),
      ran,
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "mcp__teamrun__terminal_write", { terminal_id: "t1", keys: "y\r" }),
        SdkMessages.toolUse("tu-3", "mcp__teamrun__terminal_list", {})], "claude-opus-5"),
      refused,
      SdkMessages.success("s-8", "Done.")
    ]);

    await turn.decide("mcp__teamrun__terminal_write", { terminal_id: "t1", keys: "y\r" }, new AbortController().signal, "tu-2");
    await TurnFeed.consume(turn, query);

    const run = listener.details.filter(t => t.providerItemId === "11111111-1111-1111-1111-111111111111:0");
    const write = listener.details.filter(t => t.providerItemId === "33333333-3333-3333-3333-333333333333:0");
    Assert.areEqual("Command:Run in a terminal:inProgress,Command:Run in Bash:completed",
      run.map(t => `${t.kind}:${String((t.payload as Record<string, unknown>)["title"])}:${String((t.payload as Record<string, unknown>)["status"])}`).join(","));
    Assert.areEqual("$ npm test\nok\n\n(exit 0)", run.at(-1)?.text);
    Assert.areEqual(JSON.stringify([["terminal_run", { terminal_id: "t1", command: "npm test" }], ["terminal_run", { terminal_id: "t1", command: "npm test" }],
      ["terminal_write", { terminal_id: "t1", keys: "••••••••" }], ["terminal_write", { terminal_id: "t1", keys: "••••••••" }]]),
      JSON.stringify([...run, ...write].map(t => JsonReader.fromValue(t.payload).toJson()).map(t => [t["servedTool"], t["servedInput"]])));
    Assert.areEqual(JSON.stringify({ toolUseId: "tu-2", servedTool: "terminal_write", servedInput: { terminal_id: "t1", keys: "••••••••" }, denied: true,
      tool: "terminal_write", command: "y\\r", terminalId: "t1", terminalTitle: null, exitCode: null, status: "failed", title: "Sent keys to a terminal" }),
      JSON.stringify(write.at(-1)?.payload));
    Assert.areEqual("$ y\\r\nThe keys weren't sent: the call was denied.", write.at(-1)?.text);
    Assert.areEqual(DetailKind.Note, listener.details.find(t => t.providerItemId === "33333333-3333-3333-3333-333333333333:1")?.kind);
    Assert.areEqual(JSON.stringify({ tool: "mcp__teamrun__terminal_list", input: {}, toolUseId: "tu-3", title: "Used mcp__teamrun__terminal_list", servedTool: "terminal_list", servedInput: {} }),
      JSON.stringify(listener.details.find(t => t.providerItemId === "33333333-3333-3333-3333-333333333333:1")?.payload));
    Assert.areEqual(1, listener.details.filter(t => JSON.stringify(t.payload).includes("\"toolUseId\":\"tu-3\"") && t.text === "[]").length);
    Assert.isFalse(listener.details.some(t => JSON.stringify(t.payload).includes("\"toolUseId\":\"tu-1\"") && t.kind === DetailKind.Note));
  }

  @TestMethod
  public async showsAToolUseThatNestsTooDeepWithTheRestLeftOutAndAllowsItWithItsWholeInput(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    const turn = new ClaudeTurn(listener, "s-1", new DeltaStream(listener, 1));
    let deep: Record<string, unknown> = {};
    for (let level = 1; level < 100; level++)
      deep = { a: deep };

    const decided = await turn.decide("Deep", deep, new AbortController().signal, "tu-1");
    await TurnFeed.consume(turn, new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "Deep", deep), SdkMessages.toolUse("tu-2", "Bash", { command: "ls" })],
        "claude-sonnet-5"),
      SdkMessages.success("s-1", "All done")
    ]));

    const note = "Nested more than 64 levels deep, so TeamRun left the rest out.";
    Assert.isTrue(decided.behavior === "allow" && decided.updatedInput === deep);
    Assert.isTrue(JSON.stringify(listener.asks[0]?.payload).includes(note));
    Assert.isTrue(listener.details.some(t => JSON.stringify(t.payload).includes(note)));
    Assert.isTrue(listener.details.some(t => t.kind === DetailKind.Command));
  }

  @TestMethod
  public async decidesToolUseThroughTheListener(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow", "deny");
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));

    const allowed = await turn.decide("Bash", { command: "ls" }, new AbortController().signal, "tu-1");
    const denied = await turn.decide("Write", { file_path: "a.ts" }, new AbortController().signal, "tu-2");
    const tool = await turn.decide("WebFetch", {}, new AbortController().signal, "tu-3");

    Assert.areEqual("allow", allowed.behavior);
    Assert.areEqual("{\"command\":\"ls\"}", JSON.stringify(allowed.behavior === "allow" ? allowed.updatedInput : null));
    Assert.areEqual("deny", denied.behavior);
    Assert.areEqual("Denied by the TeamRun user.", denied.behavior === "deny" ? denied.message : null);
    Assert.areEqual("deny", tool.behavior);
    Assert.areEqual("pending:1,pending:2,pending:3", listener.asks.map(t => t.providerRequestId).join(","));
    Assert.areEqual(ApprovalKind.Command, listener.asks[0]?.kind);
    Assert.areEqual("Bash", listener.asks[0]?.nativeKind);
    Assert.areEqual("Bash: ls", listener.asks[0]?.summary);
    Assert.areEqual("{\"tool\":\"Bash\",\"input\":{\"command\":\"ls\"}}", JSON.stringify(listener.asks[0]?.payload));
    Assert.areEqual(ApprovalKind.FileChange, listener.asks[1]?.kind);
    Assert.areEqual(ApprovalKind.Tool, listener.asks[2]?.kind);
    Assert.areEqual("WebFetch", listener.asks[2]?.summary);
    Assert.areEqual("allow:Approved:Once,deny:Denied:Once", listener.asks[0]?.options.map(t => [t.id, t.outcome, t.scope].join(":")).join(","));
  }

  @TestMethod
  public async cutsALongCommandWithAMarkAndShowsAnotherToolsInputValues(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const signal = new AbortController().signal;
    const command = `echo ${"a".repeat(600)}`;

    await turn.decide("Bash", { command }, signal, "tu-1");
    await turn.decide("WebFetch", { url: "https://example.com/x", prompt: "Summarize it" }, signal, "tu-2");
    await turn.decide("mcp__x__delete", { owner: "o", repo: "r", force: true, ids: [1, 2], extra: "z" }, signal, "tu-3");
    await turn.decide("WebSearch", { query: "q".repeat(300) }, signal, "tu-4");

    Assert.areEqual(`Bash: ${command.slice(0, 493)}…`, listener.asks[0]?.summary);
    Assert.areEqual(500, listener.asks[0]?.summary.length);
    Assert.areEqual(JSON.stringify({ tool: "Bash", input: { command } }), JSON.stringify(listener.asks[0]?.payload));
    Assert.areEqual("WebFetch (url: https://example.com/x, prompt: Summarize it)", listener.asks[1]?.summary);
    Assert.areEqual("mcp__x__delete (owner: o, repo: r, force: true, ids: [1,2], …)", listener.asks[2]?.summary);
    Assert.areEqual(`WebSearch (query: ${"q".repeat(199)}…)`, listener.asks[3]?.summary);
  }

  @TestMethod
  public async showsOnlyTheKeysOfATeamRunToolInputThatCanCarryASecret(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const signal = new AbortController().signal;
    const password = "p".repeat(300);

    await turn.decide("mcp__teamrun__browser_type", { element: { ref: "e1", name: "Password" }, text: password }, signal, "tu-1");
    await turn.decide("mcp__teamrun__terminal_write", { terminal_id: "t-1", keys: `${password}\r` }, signal, "tu-2");

    Assert.areEqual("mcp__teamrun__browser_type (element, text)", listener.asks[0]?.summary);
    Assert.areEqual("mcp__teamrun__terminal_write (terminal_id, keys)", listener.asks[1]?.summary);
    Assert.isFalse(listener.asks.some(t => t.summary.includes("ppp")));
  }

  @TestMethod
  public async asksAskUserQuestionAsQuestionsAndAllowsItWithTheAnswersByQuestion(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.answers.push([new QuestionAnswer("Which platform?", ["Desktop app"], null), new QuestionAnswer("Which parts?", ["Attachments", "Slash commands"], "Themes")]);
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const signal = new AbortController().signal;

    const answered = await turn.decide("AskUserQuestion", ClaudeTurnTests.questions, signal, "tu-q");

    Assert.areEqual("allow", answered.behavior);
    Assert.areEqual(JSON.stringify({ ...ClaudeTurnTests.questions, answers: { "Which platform?": "Desktop app", "Which parts?": "Attachments, Slash commands, Themes" } }),
      JSON.stringify(answered.behavior === "allow" ? answered.updatedInput : null));
    Assert.areEqual(0, listener.asks.length);
    Assert.areEqual("pending:1", listener.questionAsks[0]?.providerRequestId);
    Assert.areEqual("AskUserQuestion", listener.questionAsks[0]?.nativeKind);
    Assert.isTrue(listener.signals[0] === signal);
    Assert.areEqual(JSON.stringify([
      { id: "Which platform?", header: "Platform", text: "Which platform?", options: [{ label: "Desktop app", description: "The window" }, { label: "Web", description: "A browser" }],
        multiple: false, other: true, secret: false },
      { id: "Which parts?", header: "Parts", text: "Which parts?", options: [{ label: "Attachments", description: "Files" }, { label: "Slash commands", description: "Commands" }],
        multiple: true, other: true, secret: false }
    ]), JSON.stringify(listener.questionAsks[0]?.questions.map(t => t.toJson())));
    Assert.isNull(listener.questionAsks[0]?.subAgent);
  }

  @TestMethod
  public async namesTheSubAgentThatAsksAskUserQuestionOnItsQuestions(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.answers.push([new QuestionAnswer("Which platform?", ["Web"], null), new QuestionAnswer("Which parts?", ["Attachments"], null)]);
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));

    const answered = await turn.decide("AskUserQuestion", ClaudeTurnTests.questions, new AbortController().signal, "tu-q", "Explore the parser");

    Assert.areEqual("allow", answered.behavior);
    Assert.areEqual("Explore the parser", listener.questionAsks.map(t => t.subAgent).join(","));
    Assert.areEqual(0, listener.asks.length);
  }

  @TestMethod
  public async deniesAskUserQuestionWhenItsQuestionsAreSkippedOrCantBeRead(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));

    const skipped = await turn.decide("AskUserQuestion", ClaudeTurnTests.questions, new AbortController().signal, "tu-q");
    const unreadable = await turn.decide("AskUserQuestion", { questions: [{ question: "Which?", header: "Pick", options: [{ label: "A", description: "" }, { label: "A", description: "" }],
      multiSelect: false }] }, new AbortController().signal, "tu-q");
    const missing = await turn.decide("AskUserQuestion", {}, new AbortController().signal, "tu-q");

    Assert.areEqual("The TeamRun user skipped these questions.", skipped.behavior === "deny" ? skipped.message : null);
    Assert.areEqual("TeamRun couldn't show these questions to its user.", unreadable.behavior === "deny" ? unreadable.message : null);
    Assert.areEqual("TeamRun couldn't show these questions to its user.", missing.behavior === "deny" ? missing.message : null);
    Assert.areEqual(1, listener.questionAsks.length);
    Assert.areEqual(0, listener.asks.length);
  }

  @TestMethod
  public async deniesAskUserQuestionAsNotAnsweredWhenTheReplyStopsWhileItWaits(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.decisionFailure = new Error("Message m2 is not open.");
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));

    const stopped = await turn.decide("AskUserQuestion", ClaudeTurnTests.questions, new AbortController().signal, "tu-q");

    Assert.areEqual("deny", stopped.behavior);
    Assert.areEqual("The TeamRun user didn't answer these questions.", stopped.behavior === "deny" ? stopped.message : null);
    Assert.areEqual(1, listener.questionAsks.length);
  }

  @TestMethod
  public async marksOnlyTheResultOfAToolUseThePersonDenied(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow", "deny", "cancel");
    const turn = new ClaudeTurn(listener, "s-1", new DeltaStream(listener, 1));
    await turn.decide("Bash", { command: "ls" }, new AbortController().signal, "tu-1");
    await turn.decide("Write", { file_path: "a.ts" }, new AbortController().signal, "tu-2");
    await turn.decide("WebFetch", {}, new AbortController().signal, "tu-3");
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [
        SdkMessages.toolResult("tu-1", "listing"),
        SdkMessages.toolResult("tu-2", "Denied by the TeamRun user.", true),
        SdkMessages.toolResult("tu-3", "Denied by the TeamRun user.", true)
      ]),
      SdkMessages.success("s-1", "All done")
    ]);

    await TurnFeed.consume(turn, query);

    Assert.areEqual([
      "{\"toolUseId\":\"tu-1\",\"isError\":false}",
      "{\"toolUseId\":\"tu-2\",\"isError\":true,\"denied\":true}",
      "{\"toolUseId\":\"tu-3\",\"isError\":true}"
    ].join(","), listener.details.map(t => JSON.stringify(t.payload)).filter(t => t.includes("toolUseId")).join(","));
  }

  @TestMethod
  public async marksADenialItAsksForAnotherTurnInThatTurnsResult(): Promise<void> {
    const asker = new RecordingTurnListener();
    asker.decisions.push("deny");
    const owner = new RecordingTurnListener();
    const asking = new ClaudeTurn(asker, "s-1", new DeltaStream(asker, 1));
    const reporting = new ClaudeTurn(owner, "s-1", new DeltaStream(owner, 1));
    await asking.decide("Write", { file_path: "a.ts" }, new AbortController().signal, "tu-2", "Explore", reporting);
    const result = () => new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "Denied by the TeamRun user.", true)]),
      SdkMessages.success("s-1", "All done")
    ]);

    await TurnFeed.consume(asking, result());
    await TurnFeed.consume(reporting, result());

    Assert.areEqual("Explore", (asker.asks[0]?.payload as Record<string, unknown> | undefined)?.["subAgent"]);
    Assert.areEqual("{\"toolUseId\":\"tu-2\",\"isError\":true}",
      asker.details.map(t => JSON.stringify(t.payload)).filter(t => t.includes("toolUseId")).join(","));
    Assert.areEqual("{\"toolUseId\":\"tu-2\",\"isError\":true,\"denied\":true}",
      owner.details.map(t => JSON.stringify(t.payload)).filter(t => t.includes("toolUseId")).join(","));
  }

  @TestMethod
  public async leavesTheResultOfASkippedAskUserQuestionUnmarked(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, "s-1", new DeltaStream(listener, 1));
    await turn.decide("AskUserQuestion", ClaudeTurnTests.questions, new AbortController().signal, "tu-q");
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      SdkMessages.user("55555555-5555-5555-5555-555555555555", [SdkMessages.toolResult("tu-q", "The TeamRun user didn't answer these questions.", true)]),
      SdkMessages.success("s-1", "All done")
    ]);

    await TurnFeed.consume(turn, query);

    Assert.areEqual("{\"toolUseId\":\"tu-q\",\"isError\":true}", listener.details.map(t => JSON.stringify(t.payload)).filter(t => t.includes("toolUseId")).join(","));
  }

  @TestMethod
  public async reportsASubAgentsOwnStepsPlanAndTextUnderItButNotItsThinking(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const agent = "11111111-1111-1111-1111-111111111111:0";
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-40", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", subagent_type: "Explore", prompt: "Find it" })], "claude-opus-5"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Looking around"), SdkMessages.thinking("Hmm"),
        SdkMessages.toolUse("toolu_b", "Bash", { command: "ls" }),
        SdkMessages.toolUse("toolu_t", "TodoWrite", { todos: [{ content: "Read", status: "in_progress", activeForm: "Reading" }] })], "claude-haiku-5", "toolu_a"),
      SdkMessages.user("33333333-3333-3333-3333-333333333333", [SdkMessages.toolResult("toolu_b", "parser.ts"), SdkMessages.toolResult("toolu_t", "ok")], "toolu_a"),
      SdkMessages.assistant("77777777-7777-7777-7777-777777777777", [SdkMessages.toolUse("toolu_n", "Agent", { description: "Read the tests" })], "claude-haiku-5", "toolu_a"),
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.toolUse("toolu_c", "Bash", { command: "rm" })], "claude-haiku-5", "toolu_x"),
      SdkMessages.user("55555555-5555-5555-5555-555555555555", [SdkMessages.toolResult("toolu_c", "gone")], "toolu_x"),
      SdkMessages.user("66666666-6666-6666-6666-666666666666", [SdkMessages.toolResult("toolu_a", "Found it in parser.ts")], null,
        { status: "completed", totalToolUseCount: 2, totalTokens: 900, totalDurationMs: 3000 }),
      SdkMessages.success("s-40", "Done.")
    ]);

    await TurnFeed.consume(turn, query);
    const agents = listener.details.filter(t => t.kind === DetailKind.SubAgent).map(t => SubAgent.fromJson(t.payload));
    const last = agents.at(-1);

    Assert.areEqual(JSON.stringify(["22222222-2222-2222-2222-222222222222:0", "22222222-2222-2222-2222-222222222222:2", `teamrun-plan:${agent}`,
      "33333333-3333-3333-3333-333333333333:0", "77777777-7777-7777-7777-777777777777:0"]), JSON.stringify(listener.details.filter(t => t.parentItemId === agent).map(t => t.providerItemId)));
    Assert.areEqual(DetailKind.Note, listener.details.find(t => t.text === "Looking around")?.kind);
    Assert.areEqual(JSON.stringify([agent, "77777777-7777-7777-7777-777777777777:0"]),
      JSON.stringify([...new Set(listener.details.filter(t => t.kind === DetailKind.SubAgent).map(t => t.providerItemId))]));
    Assert.areEqual("Completed|Explore|claude-haiku-5|2|900|3000", `${last?.status}|${last?.type}|${last?.model}|${last?.toolUses}|${last?.tokens}|${last?.durationMs}`);
    Assert.isFalse(listener.details.some(t => t.kind === DetailKind.Text || t.text === "Hmm" || t.providerItemId === "teamrun-plan"));
    Assert.isFalse(listener.details.some(t => t.providerItemId?.startsWith("44444444") === true || t.providerItemId?.startsWith("55555555") === true));
    Assert.isNull(listener.details.find(t => t.providerItemId === "66666666-6666-6666-6666-666666666666:0")?.parentItemId);
    Assert.areEqual("claude-opus-5", listener.lastObserved?.model);
  }

  @TestMethod
  public async namesTheSubAgentThatAsksForATool(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    listener.defaultDecision = "allow";

    await turn.decide("Bash", { command: "npm test" }, new AbortController().signal, "toolu_b", "Explore the parser");
    await turn.decide("Bash", { command: "npm test" }, new AbortController().signal, "toolu_c");

    Assert.areEqual(JSON.stringify(["Explore the parser", null]), JSON.stringify(listener.asks.map(t => (t.payload as Record<string, unknown>)["subAgent"] ?? null)));
  }

  @TestMethod
  public async sendsAHiddenVersionWithoutTheReasonOnlyWithARequestForACallThatTypes(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    listener.defaultDecision = "allow";
    const signal = new AbortController().signal;
    const write = "mcp__teamrun__terminal_write";

    await turn.decide(write, { terminal_id: "t1", keys: "hunter2" }, signal, "toolu_a", "Explore", null, "Sends hunter2");
    await turn.decide(write, { terminal_id: "t1", keys: 5 }, signal, "toolu_b");
    await turn.decide("mcp__other__terminal_write", { terminal_id: "t1", keys: "y" }, signal, "toolu_c");

    Assert.isTrue(JSON.stringify(listener.asks[0]?.payload).includes("hunter2"));
    Assert.areEqual(JSON.stringify([
      { summary: write, payload: { tool: write, input: { terminal_id: "t1", keys: "••••••••" }, subAgent: "Explore" } },
      { summary: write, payload: { tool: write, input: Resources.unreadTypedInput } }, null]), JSON.stringify(listener.asks.map(t => t.hidden)));
  }

  @TestMethod
  public async failsOnTheUsageLimitWithItsResetWhenTheAccountIsRejectedWithoutOverage(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));

    await TurnFeed.consume(turn, new FakeClaudeQuery([
      SdkMessages.init("s-7", "none", null, []),
      SdkMessages.rateLimit("s-7", "rejected", 1_800_000_000, "rejected"),
      { ...SdkMessages.assistant(SdkMessages.uuid("1"), [SdkMessages.text("Half an answer")], "claude-opus-5"), error: "rate_limit" },
      SdkMessages.limited("77777777-7777-7777-7777-777777777777", "You've hit your limit"),
      SdkMessages.success("s-7", "You've hit your limit")
    ]));
    const result = turn.toResult();

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual(Resources.formatUsageLimitReached(Resources.claudeDisplayName), result.error);
    Assert.areEqual(new Date(1_800_000_000_000).toISOString(), result.limit?.resetsAt);
    Assert.areEqual("Half an answer", listener.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async putsANoteInPlaceOfAnAnswerClaudeCodeTakesBackAlsoAHelpers(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const broken = SdkMessages.uuid("2");
    const helped = SdkMessages.uuid("4");
    const shown = (): string => {
      const last = new Map(listener.details.filter(t => t.kind !== DetailKind.SubAgent).map(t => [t.providerItemId, `${t.kind}: ${t.text}`]));
      return [...last.values()].join("\n");
    };

    await TurnFeed.consume(turn, new FakeClaudeQuery([
      SdkMessages.init("s-7", "none", null, []),
      SdkMessages.assistant(SdkMessages.uuid("1"), [SdkMessages.text("I look."), SdkMessages.toolUse("toolu_a", "Agent", { description: "Read the tests" })],
        "claude-opus-5"),
      SdkMessages.assistant(helped, [SdkMessages.text("The tests are bro")], "claude-opus-5", "toolu_a"),
      { ...SdkMessages.assistant(SdkMessages.uuid("5"), [SdkMessages.text("The tests are short.")], "claude-opus-5", "toolu_a"), supersedes: [helped] },
      SdkMessages.messageStart("s-7", SdkMessages.uuid("6")),
      SdkMessages.textDelta("s-7", SdkMessages.uuid("7"), 0, "The answer is bro"),
      SdkMessages.assistant(broken, [SdkMessages.text("The answer is bro")], "claude-opus-5"),
      { ...SdkMessages.assistant(SdkMessages.uuid("3"), [SdkMessages.text("The answer is 4.")], "claude-sonnet-5"),
        supersedes: [broken, SdkMessages.uuid("8")] },
      SdkMessages.success("s-7", "The answer is 4.")
    ]));

    Assert.areEqual(["Text: I look.", `Note: ${Resources.claudeAnswerTakenBack}`, "Note: The tests are short.", `Note: ${Resources.claudeAnswerTakenBack}`,
      "Text: The answer is 4."].join("\n"), shown());
    Assert.areEqual("claude-sonnet-5", turn.toResult().observed.model);
  }

  @TestMethod
  public async putsOneNoteInPlaceOfAnAnswerItsRefusalNoticeAlsoTakesBack(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const broken = SdkMessages.uuid("1");

    await TurnFeed.consume(turn, new FakeClaudeQuery([
      SdkMessages.init("s-7", "none", null, []),
      SdkMessages.assistant(broken, [SdkMessages.text("The answer is bro")], "claude-opus-5"),
      SdkMessages.refusalFallback("s-7"),
      SdkMessages.refusalFallback("s-7", [broken]),
      { ...SdkMessages.assistant(SdkMessages.uuid("2"), [SdkMessages.text("The answer is 4.")], "claude-sonnet-5"), supersedes: [broken] },
      SdkMessages.success("s-7", "The answer is 4.")
    ]));

    Assert.areEqual(["The answer is bro", Resources.claudeAnswerTakenBack, "The answer is 4."].join("\n"), listener.details.map(t => t.text).join("\n"));
  }

  @TestMethod
  public async keepsTheModelThatAnsweredWhenClaudeCodeAddsANoticeOfItsOwn(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const notice = SdkMessages.limited("77777777-7777-7777-7777-777777777777", "You've hit your limit");

    await TurnFeed.consume(turn, new FakeClaudeQuery([
      SdkMessages.init("s-7", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent", { description: "Read the tests" })],
        "claude-opus-5"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Reading.")], "claude-haiku-5", "toolu_a"),
      { ...notice, uuid: "33333333-3333-3333-3333-333333333333", parent_tool_use_id: "toolu_a" },
      SdkMessages.rateLimit("s-7", "rejected", 1_800_000_000, "rejected"),
      notice,
      SdkMessages.success("s-7", "You've hit your limit")
    ]));

    const helpers = listener.details.filter(t => t.kind === DetailKind.SubAgent).map(t => SubAgent.fromJson(t.payload).model);
    Assert.areEqual("claude-opus-5", turn.toResult().observed.model);
    Assert.areEqual("claude-haiku-5", helpers.at(-1));
    Assert.isFalse([...helpers, ...listener.observations.map(t => t.model)].includes("<synthetic>"));
  }

  @TestMethod
  public async readsNoUsageLimitUnlessARejectedAccountWithoutOverageAlsoEndsTheTurnOnIt(): Promise<void> {
    const cases = [
      [SdkMessages.rateLimit("s-8", "rejected", 1_800_000_000, "allowed")],
      [SdkMessages.rateLimit("s-8", "rejected", 1_800_000_000, "allowed_warning")],
      [SdkMessages.rateLimit("s-8", "allowed_warning", 1_800_000_000)],
      [SdkMessages.rateLimit("s-8", "rejected")],
      []
    ];
    const outcomes: string[] = [];
    for (const [index, events] of cases.entries()) {
      const listener = new RecordingTurnListener();
      const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
      const ended = index === 3 ? SdkMessages.assistant("88888888-8888-8888-8888-888888888888", [SdkMessages.text("Done")], "claude-opus-5")
        : SdkMessages.limited("88888888-8888-8888-8888-888888888888", "You've hit your limit");
      await TurnFeed.consume(turn, new FakeClaudeQuery([SdkMessages.init("s-8", "none", null, []), ...events, ended, SdkMessages.success("s-8", "Done")]));
      const result = turn.toResult();
      outcomes.push(`${result.outcome}:${String(result.limit)}`);
    }

    Assert.areEqual(Array(cases.length).fill(`${TurnOutcome.Completed}:null`).join(","), outcomes.join(","));
  }

  private static sharing(listener: RecordingTurnListener, secrets: TerminalSecrets): ClaudeTurn {
    return new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, new ClaudeTasks(), Resources.claudeUsageTimeout, new ClaudePlan(),
      new ClaudeSubAgents(), null, null, Resources.claudeDisplayName, secrets);
  }

  @TestMethod
  public async recordsForEachKindOfRequestWhetherItsSummaryHoldsAllOfIt(): Promise<void> {
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));
    const signal = new AbortController().signal;
    const wholeOf = async (tool: string, input: Record<string, unknown>, subAgent: string | null = null, reason: string | null = null): Promise<boolean> => {
      await turn.decide(tool, input, signal, "tu-1", subAgent, null, reason);
      return listener.asks.at(-1)!.isSummaryWhole;
    };
    const described = { command: "npm test", description: "Runs the tests" };
    const whole = [await wholeOf("Bash", { command: "npm test" }), await wholeOf("Bash", described),
      await wholeOf("Bash", { command: "npm test\nnpm run lint" }),
      await wholeOf("Read", { file_path: "a.ts" }), await wholeOf("mcp__x__list", {}),
      await wholeOf("WebFetch", { url: "https://example.com/x", prompt: "Sum it up" })];
    const short = [await wholeOf("Bash", { ...described, timeout: 600000 }), await wholeOf("Bash", { ...described, run_in_background: true }),
      await wholeOf("Bash", { ...described, dangerouslyDisableSandbox: true }), await wholeOf("Bash", { ...described, shell: "zsh" }),
      await wholeOf("Bash", { ...described, description: { note: "x" } }), await wholeOf("PowerShell", described), await wholeOf("mcp__x__run", described),
      await wholeOf("Read", { file_path: "a.ts", description: "Reads it" }),
      await wholeOf("Bash", { command: "npm test", timeout: 600000 }),
      await wholeOf("Bash", { command: "npm test" }, "Explore"), await wholeOf("Bash", { command: "npm test" }, null, "It writes files"),
      await wholeOf("Bash", { command: "x".repeat(600) }), await wholeOf("Edit", { file_path: "a.ts", old_string: "a", new_string: "b" }),
      await wholeOf("Write", { file_path: "a.ts", content: "a" }), await wholeOf("mcp__x__delete", { a: 1, b: 2, c: 3, d: 4, e: 5 }),
      await wholeOf("WebSearch", { query: "q".repeat(300) }), await wholeOf("mcp__teamrun__terminal_write", { terminal_id: "t-1", keys: "ls" })];

    Assert.isTrue(whole.every(t => t), JSON.stringify(whole));
    Assert.isFalse(short.some(t => t), JSON.stringify(short));
  }
}
