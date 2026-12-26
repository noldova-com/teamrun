/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { TurnRequest, WakeTurn } from "@noldova/teamrun.core";
import { type ReplyUsage, RequestedSettings } from "@noldova/teamrun.protocol";
import { ClaudeUsageLedger } from "@noldova/teamrun.providers";

import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { FakeClaudeQuery, type FakeQueryStep } from "../../fixtures/fake-claude-query.fixture.js";
import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SdkMessages } from "../../fixtures/sdk-messages.fixture.js";
import { StampedStep } from "../../fixtures/stamped-step.fixture.js";
import { WaitForCloseStep } from "../../fixtures/wait-for-close-step.fixture.js";
import { WaitForInputStep } from "../../fixtures/wait-for-input-step.fixture.js";

@TestClass
export class ClaudeUsageLedgerTests {
  private static readonly session: string = "s-usage";
  private static readonly model: string = "claude-opus-5";
  private static readonly message: "11111111-1111-1111-1111-111111111111" = "11111111-1111-1111-1111-111111111111";
  private static readonly oneTurn: string = "1000 100 0.25 600 300";

  @TestMethod
  public async givesEachReplyOfASessionItsOwnTokensAndCost(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next = new FakeClaudeQuery([...ClaudeUsageLedgerTests.turn(1), ...ClaudeUsageLedgerTests.turn(2),
      ...ClaudeUsageLedgerTests.turn(4), new WaitForCloseStep()]);
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    await adapter.runTurn(host.createRequest("One"), listener, new AbortController().signal);
    await adapter.runTurn(host.createRequest("Two", null, ClaudeUsageLedgerTests.session), listener, new AbortController().signal);
    await adapter.runTurn(host.createRequest("Three", null, ClaudeUsageLedgerTests.session), listener, new AbortController().signal);

    Assert.areEqual(1, host.factory.queries.length);
    Assert.areEqual(`${ClaudeUsageLedgerTests.oneTurn}|${ClaudeUsageLedgerTests.oneTurn}|2000 200 0.5 1200 600`, ClaudeUsageLedgerTests.format(listener));
  }

  @TestMethod
  @TestData(null)
  @TestData("entry-1")
  public async leavesOutWhatAContinuedOrCopiedSessionUsedBefore(resumeAt: string | null): Promise<void> {
    using host = new ClaudeTestHost();
    const session = Object.isNull(resumeAt) ? ClaudeUsageLedgerTests.session : "s-copy";
    host.factory.next = new FakeClaudeQuery(ClaudeUsageLedgerTests.turn(4, session));
    host.factory.next.planUsageResult = ClaudeUsageLedgerTests.saved(3);
    const listener = new RecordingTurnListener();

    await host.createAdapter().runTurn(ClaudeUsageLedgerTests.resumed(host, resumeAt), listener, new AbortController().signal);

    Assert.areEqual(ClaudeUsageLedgerTests.oneTurn, ClaudeUsageLedgerTests.format(listener));
  }

  @TestMethod
  public async showsNoUseForAContinuedSessionsFirstReplyWhenItsSavedTotalComesTooLate(): Promise<void> {
    using host = new ClaudeTestHost();
    const answered = new GateStep();
    const saved = Promise.withResolvers<unknown>();
    const [input, init, answer, result] = ClaudeUsageLedgerTests.turn(4);
    Assert.isDefined(input);
    Assert.isDefined(init);
    Assert.isDefined(answer);
    Assert.isDefined(result);
    host.factory.next = new FakeClaudeQuery([input, init, answer, answered, result, ...ClaudeUsageLedgerTests.turn(5), new WaitForCloseStep()]);
    host.factory.next.planUsageResult = saved.promise;
    const adapter = host.createAdapter();
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    const running = adapter.runTurn(ClaudeUsageLedgerTests.resumed(host), first, new AbortController().signal);
    await answered.reached;
    saved.resolve(ClaudeUsageLedgerTests.saved(4));
    await saved.promise;
    answered.open();
    await running;
    await adapter.runTurn(ClaudeUsageLedgerTests.resumed(host), second, new AbortController().signal);

    Assert.areEqual(String.empty, ClaudeUsageLedgerTests.format(first));
    Assert.areEqual(ClaudeUsageLedgerTests.oneTurn, ClaudeUsageLedgerTests.format(second));
  }

  @TestMethod
  public async showsNoUseForAContinuedSessionsFirstReplyWhenItsSavedTotalCannotBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next = new FakeClaudeQuery(ClaudeUsageLedgerTests.turn(4));
    host.factory.next.planUsageFailure = new Error("Usage unavailable");
    const listener = new RecordingTurnListener();

    await host.createAdapter().runTurn(ClaudeUsageLedgerTests.resumed(host), listener, new AbortController().signal);

    Assert.areEqual(String.empty, ClaudeUsageLedgerTests.format(listener));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsWhatClaudeCodesOwnTurnUsedOutOfTheNextReply(isWoken: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next = new FakeClaudeQuery([...ClaudeUsageLedgerTests.turn(1), ClaudeUsageLedgerTests.answer("A command ended"),
      ClaudeUsageLedgerTests.total(3), ...ClaudeUsageLedgerTests.turn(4), new WaitForCloseStep()]);
    const adapter = host.createAdapter();
    const first = new RecordingTurnListener();
    const own = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    first.wakeTurn = isWoken ? new WakeTurn({}) : null;
    const wake = first.wakeTurn?.follow(own, new AbortController().signal);

    await adapter.runTurn(host.createRequest("One"), first, new AbortController().signal);
    await wake;
    await adapter.runTurn(host.createRequest("Two", null, ClaudeUsageLedgerTests.session), second, new AbortController().signal);

    Assert.areEqual(ClaudeUsageLedgerTests.oneTurn, ClaudeUsageLedgerTests.format(first));
    Assert.areEqual(isWoken ? "2000 200 null 1200 600" : String.empty, ClaudeUsageLedgerTests.format(own));
    Assert.areEqual(ClaudeUsageLedgerTests.oneTurn, ClaudeUsageLedgerTests.format(second));
  }

  @TestMethod
  public startsFromNothingInTheSessionThatClearOpens(): void {
    const ledger = new ClaudeUsageLedger();

    ledger.noteResult(ClaudeUsageLedgerTests.session, ClaudeUsageLedgerTests.total(3));
    ledger.noteResult("s-cleared", SdkMessages.success("s-cleared", String.empty));
    const cleared = ledger.latestTurn;
    ledger.noteResult("s-cleared", ClaudeUsageLedgerTests.total(1));

    Assert.areEqual("null null 0 null null", ClaudeUsageLedgerTests.formatUsage(cleared));
    Assert.areEqual(ClaudeUsageLedgerTests.oneTurn, ClaudeUsageLedgerTests.formatUsage(ledger.latestTurn));
  }

  @TestMethod
  public startsFromNothingWhenAContinuedSessionIsClearedFirst(): void {
    const continued = new ClaudeUsageLedger();
    const copied = new ClaudeUsageLedger();
    continued.resume(ClaudeUsageLedgerTests.session);
    copied.resume(null);
    copied.noteSaved(ClaudeUsageLedgerTests.saved(3));

    for (const ledger of [continued, copied]) {
      ledger.noteResult("s-cleared", SdkMessages.success("s-cleared", String.empty));
      ledger.noteResult("s-cleared", ClaudeUsageLedgerTests.total(1));
      Assert.areEqual(ClaudeUsageLedgerTests.oneTurn, ClaudeUsageLedgerTests.formatUsage(ledger.latestTurn));
    }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public keepsTheTotalWhenAFailureReportsLessOrNothing(isEmpty: boolean): void {
    const ledger = new ClaudeUsageLedger();

    ledger.noteResult(ClaudeUsageLedgerTests.session, ClaudeUsageLedgerTests.total(3));
    ledger.noteResult(ClaudeUsageLedgerTests.session, isEmpty ? {}
      : SdkMessages.failure(ClaudeUsageLedgerTests.session, "error_during_execution", ["Crashed"]));
    const failed = ledger.latestTurn;
    ledger.noteResult(ClaudeUsageLedgerTests.session, ClaudeUsageLedgerTests.total(4));

    Assert.isNull(failed);
    Assert.areEqual(ClaudeUsageLedgerTests.oneTurn, ClaudeUsageLedgerTests.formatUsage(ledger.latestTurn));
  }

  @TestMethod
  public waitsForTheNextTotalWhenAContinuedSessionsFirstTurnFailsWithoutFigures(): void {
    const ledger = new ClaudeUsageLedger();
    ledger.resume(ClaudeUsageLedgerTests.session);

    ledger.noteResult(ClaudeUsageLedgerTests.session, SdkMessages.failure(ClaudeUsageLedgerTests.session, "error_during_execution", ["Crashed"]));
    ledger.noteResult(ClaudeUsageLedgerTests.session, ClaudeUsageLedgerTests.total(4));
    const unknown = ledger.latestTurn;
    ledger.noteSaved(ClaudeUsageLedgerTests.saved(1));
    ledger.noteResult(ClaudeUsageLedgerTests.session, ClaudeUsageLedgerTests.total(5));

    Assert.isNull(unknown);
    Assert.areEqual(ClaudeUsageLedgerTests.oneTurn, ClaudeUsageLedgerTests.formatUsage(ledger.latestTurn));
  }

  private static resumed(host: ClaudeTestHost, resumeAt: string | null = null): TurnRequest {
    return new TurnRequest(null, host.directory.path, "Continue", new RequestedSettings("claude", null, null), ClaudeUsageLedgerTests.session, [],
      null, null, {}, false, null, [], resumeAt);
  }

  private static turn(turns: number, session: string = ClaudeUsageLedgerTests.session): readonly FakeQueryStep[] {
    return [new WaitForInputStep(), SdkMessages.init(session, "user", null, []), new StampedStep(ClaudeUsageLedgerTests.answer("Done")),
      new StampedStep(ClaudeUsageLedgerTests.total(turns, session))];
  }

  private static answer(text: string): ReturnType<typeof SdkMessages.assistant> {
    return SdkMessages.assistant(ClaudeUsageLedgerTests.message, [SdkMessages.text(text)], ClaudeUsageLedgerTests.model);
  }

  private static total(turns: number, session: string = ClaudeUsageLedgerTests.session): SDKResultMessage {
    return { ...SdkMessages.success(session, "Done"), total_cost_usd: 0.25 * turns, modelUsage: ClaudeUsageLedgerTests.usageOf(turns) };
  }

  private static saved(turns: number): unknown {
    return { session: { total_cost_usd: 0.25 * turns, model_usage: ClaudeUsageLedgerTests.usageOf(turns) } };
  }

  private static usageOf(turns: number): SDKResultMessage["modelUsage"] {
    return { [ClaudeUsageLedgerTests.model]: { inputTokens: 100 * turns, outputTokens: 100 * turns, cacheReadInputTokens: 600 * turns,
      cacheCreationInputTokens: 300 * turns, webSearchRequests: 0, costUSD: 0.25 * turns, contextWindow: 200_000, maxOutputTokens: 32_000 } };
  }

  private static format(listener: RecordingTurnListener): string {
    return listener.usages.map(t => ClaudeUsageLedgerTests.formatUsage(t)).join("|");
  }

  private static formatUsage(usage: ReplyUsage | null): string {
    return [usage?.inputTokens, usage?.outputTokens, usage?.costUsd, usage?.cacheReadTokens, usage?.cacheWriteTokens].map(String).join(" ");
  }
}
