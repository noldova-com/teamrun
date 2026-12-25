/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { existsSync, writeFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod, Timeout } from "@noldova/context.testing";
import { type MovableCommand, Resources as CoreResources, TurnOutcome, TurnSteer } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { DetailKind, InstructionKey, MessageAttachment, ObservedSettings } from "@noldova/teamrun.protocol";
import { CodexItemReader, CodexMoveEnds, CodexMoves, CodexTurn, Deadline, DeltaStream, Resources } from "@noldova/teamrun.providers";

import { CodexTestHost } from "../../fixtures/codex-test-host.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { WaitingCodex } from "../../fixtures/waiting-codex.fixture.js";

@TestClass
export class CodexMovesTests {
  private readonly timer: ManualTimer = new ManualTimer();
  private readonly listener: RecordingTurnListener = new RecordingTurnListener();
  private readonly turn: CodexTurn = new CodexTurn("t-1", this.listener, new ObservedSettings("codex", null, null, null), new CodexItemReader(),
    new DeltaStream(this.listener, 1));
  private readonly asked: string[] = [];
  private answer: Promise<void> = Promise.resolve();
  private readonly lists: (Promise<ReadonlySet<string> | null> | ReadonlySet<string> | null)[] = [];
  private readonly listSignals: AbortSignal[] = [];
  private readonly unhandled: (() => Promise<void>)[] = [];
  private readonly moves: CodexMoves = new CodexMoves(this.turn, this.listener, this.timer, t => new Deadline(this.timer, Resources.codexPollQuiet, t),
    t => this.list(t), () => this.unhandled.shift()?.() ?? Promise.resolve(), t => this.record(t));

  @TestMethod
  public async offersACommandInItsFirstWaitAndWithdrawsItOnceItEnds(): Promise<void> {
    await this.startAsync("c-1", "/bin/bash -lc 'npm test'");
    await this.sendAsync("item/started", { threadId: "other", item: { id: "c-9", type: "commandExecution", command: "ls", status: "inProgress" } });
    await this.sendAsync("item/started", { item: { id: "c-9", type: "commandExecution", command: "ls", status: "inProgress" } });
    await this.sendAsync("item/started", { threadId: "t-1", item: { id: "u-1", type: "userMessage" } });
    await this.sendAsync("item/started", { threadId: "t-1", item: { id: "c-8", type: "commandExecution", command: "ls", status: "completed" } });
    await this.sendAsync("item/agentMessage/delta", { threadId: "t-1", itemId: "m-1", delta: "Hi" });
    const during = [this.offers(), this.listener.settledCommands.join()];
    await this.endAsync("c-1");

    Assert.areEqual(JSON.stringify(["c-1", ""]), JSON.stringify(during));
    Assert.areEqual("c-1", this.listener.settledCommands.join());
    Assert.isFalse(await this.offer(0).move());
    Assert.areEqual("", this.asked.join());
  }

  @TestMethod
  public async offersThePolledCommandOnceTheTurnIsQuietAndWithdrawsItWhenTheTurnGoesOn(): Promise<void> {
    await this.startAsync("c-1", "npm run dev");
    await this.startAsync("c-2", "npm test");
    await this.countAsync();
    const afterTheRound = [this.offers(), this.listener.settledCommands.join()];
    this.timer.advance(Resources.codexPollQuiet - 1);
    await this.settleAsync();
    const early = this.offers();
    this.timer.advance(1);
    await this.settleAsync();
    const quiet = this.offers();
    await this.pollAsync("c-1");
    this.timer.advance(Resources.codexPollQuiet);
    await this.settleAsync();
    const polled = this.offers();
    await this.sendAsync("item/started", { threadId: "t-1", item: { id: "r-1", type: "reasoning" } });
    this.timer.advance(Resources.codexPollQuiet);
    await this.settleAsync();
    const thinking = [this.offers(), this.listener.settledCommands.length];
    await this.endAsync("r-1");
    await this.endAsync("c-1");
    this.timer.advance(Resources.codexPollQuiet);
    await this.settleAsync();

    Assert.areEqual(JSON.stringify(["c-1,c-2", "c-1,c-2"]), JSON.stringify(afterTheRound));
    Assert.areEqual("c-1,c-2", early);
    Assert.areEqual("c-1,c-2,c-2", quiet);
    Assert.areEqual("c-1,c-2,c-2,c-1", polled);
    Assert.areEqual(JSON.stringify(["c-1,c-2,c-2,c-1", 4]), JSON.stringify(thinking));
    Assert.areEqual("c-1,c-2,c-2,c-1,c-2", this.offers());
  }

  @TestMethod
  public async offersNothingWhileTheTurnWaitsForThePerson(): Promise<void> {
    await this.startAsync("c-1", "npm test");
    const held = Promise.withResolvers<string>();
    this.listener.heldDecision = held.promise;
    const asking = this.askAsync();
    const during = [this.offers(), this.listener.settledCommands.join()];
    held.resolve("accept");
    await asking;

    Assert.areEqual(JSON.stringify(["c-1", "c-1"]), JSON.stringify(during));
    Assert.areEqual("c-1,c-1", this.offers());
  }

  @TestMethod
  public async goesOnWhenOnlyTheCommandRunsAndCountsTheMoveOnlyWhileItStillRuns(): Promise<void> {
    await this.startAsync("c-1", "npm test");
    const moved = await this.offer(0).move();
    await this.countAsync();
    await this.passQuietAsync();
    const afterTheMove = [this.offers(), this.listener.settledCommands.join()];
    await this.pollAsync("c-1");
    await this.passQuietAsync();
    const polledAgain = this.offers();
    const answer = Promise.withResolvers<void>();
    this.answer = answer.promise;
    const ending = this.offer(1).move();
    await this.settleAsync();
    await this.endAsync("c-1");
    answer.resolve();

    Assert.areEqual(JSON.stringify([true, false]), JSON.stringify([moved, await ending]));
    Assert.areEqual(JSON.stringify(["c-1", "c-1"]), JSON.stringify(afterTheMove));
    Assert.areEqual("c-1,c-1", polledAgain);
    Assert.areEqual("npm test,npm test", this.asked.join());
  }

  @TestMethod
  public async goesOnForALaterCommandWhileOneMovedInItsFirstWaitStillRuns(): Promise<void> {
    await this.startAsync("c-1", "npm run dev");
    await this.offer(0).move();
    await this.startAsync("c-2", "npm test");
    const moved = await this.offer(1).move();

    Assert.isTrue(moved);
    Assert.areEqual("c-1,c-2", this.offers());
    Assert.areEqual("npm run dev,npm test", this.asked.join());
  }

  @TestMethod
  @TestData(1)
  @TestData(2)
  public async movesEveryCommandInItsFirstWaitTogether(moves: number): Promise<void> {
    await this.startAsync("c-1", "npm run dev");
    await this.startAsync("c-2", "npm test");
    const moved = await Promise.all([this.offer(0), this.offer(1)].slice(0, moves).map(t => t.move()));
    await this.countAsync();
    await this.passQuietAsync();

    Assert.isTrue(moved.every(t => t));
    Assert.areEqual("npm run dev + npm test", this.asked.join());
    Assert.areEqual(JSON.stringify(["c-1,c-2", "c-1,c-2"]), JSON.stringify([this.offers(), this.listener.settledCommands.join()]));
  }

  @TestMethod
  public async goesOnOnceCodexListsEveryCommandInItsFirstWait(): Promise<void> {
    this.lists.push(new Set(), new Set(["c-1"]), new Set(["c-1", "c-2"]));
    await this.startAsync("c-1", "npm run dev", "1");
    await this.startAsync("c-2", "npm test", "2");
    const moving = this.offer(0).move();
    await this.settleAsync();
    this.timer.advance(Resources.codexListPause);
    await this.settleAsync();
    this.timer.advance(2 * Resources.codexListPause);

    Assert.isTrue(await moving);
    Assert.areEqual(0, this.lists.length);
    Assert.areEqual("npm run dev + npm test", this.asked.join());
  }

  @TestMethod
  public async movesACommandCodexReportedBeforeTheListItIsMissingFrom(): Promise<void> {
    this.lists.push(new Set(["c-1"]), new Set(["c-1", "c-2"]));
    this.unhandled.push(() => Promise.resolve(), () => this.startAsync("c-2", "npm test", "2"));
    await this.startAsync("c-1", "npm run dev", "1");

    Assert.isTrue(await this.offer(0).move());
    Assert.areEqual(0, this.lists.length);
    Assert.areEqual("npm run dev + npm test", this.asked.join());
  }

  @TestMethod
  public async asksForTheListAtGrowingPausesUntilTheCommandsFirstWaitEnds(): Promise<void> {
    this.lists.push(new Set(), new Set(), new Set());
    await this.startAsync("c-1", "npm test", "1");
    const left: number[] = [];
    const moving = this.offer(0).move();
    for (const passed of [0, Resources.codexListPause - 1, 1, 2 * Resources.codexListPause - 1, 1]) {
      this.timer.advance(passed);
      await this.settleAsync();
      left.push(this.lists.length);
    }
    const early = this.asked.join();
    await this.countAsync();

    Assert.isTrue(await moving);
    Assert.areEqual(JSON.stringify([2, 2, 1, 1, 0]), JSON.stringify(left));
    Assert.areEqual(JSON.stringify(["", "npm test"]), JSON.stringify([early, this.asked.join()]));
  }

  @TestMethod
  public async asksForTheListAtMostOneLongestPauseLaterAfterManyInterruptedPauses(): Promise<void> {
    this.lists.push(new Set());
    await this.startAsync("c-1", "npm test", "1");
    const moving = this.offer(0).move();
    await this.settleAsync();
    for (let item = 0; item < 40; item++) {
      this.lists.push(new Set());
      await this.sendAsync("item/started", { threadId: "t-1", item: { id: `r-${String(item)}`, type: "reasoning" } });
      await this.settleAsync();
      await this.endAsync(`r-${String(item)}`);
      await this.settleAsync();
    }
    const left = [this.lists.length];
    this.lists.push(new Set());
    for (const passed of [Resources.codexListPauseLimit - 1, 1]) {
      this.timer.advance(passed);
      await this.settleAsync();
      left.push(this.lists.length);
    }
    await this.countAsync();

    Assert.isTrue(await moving);
    Assert.areEqual(JSON.stringify([0, 1, 0]), JSON.stringify(left));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async endsTheMoveOfACommandThatEndsWhileAnotherIsUnlisted(isBefore: boolean): Promise<void> {
    const held = Promise.withResolvers<ReadonlySet<string>>();
    this.lists.push(held.promise);
    await this.startAsync("c-1", "npm test", "1");
    if (isBefore)
      await this.startAsync("c-2", "npm run dev", "2");
    const moving = this.offer(0).move();
    await this.settleAsync();
    if (!isBefore)
      await this.startAsync("c-2", "npm run dev", "2");
    await this.endAsync("c-1");
    const moved = await Promise.race([moving, this.settleAsync()]);
    held.resolve(new Set());

    Assert.areEqual(JSON.stringify([false, ""]), JSON.stringify([moved, this.asked.join()]));
  }

  @TestMethod
  public async goesOnWhenCodexCantListItsCommands(): Promise<void> {
    this.lists.push(null);
    await this.startAsync("c-1", "npm test", "1");

    Assert.isTrue(await this.offer(0).move());
    Assert.areEqual("npm test", this.asked.join());
  }

  @TestMethod
  public async asksForNoListOfACommandPastItsFirstWait(): Promise<void> {
    await this.startAsync("c-1", "npm test", "1");
    await this.countAsync();
    await this.passQuietAsync();

    Assert.isTrue(await this.offer(1).move());
    Assert.areEqual("npm test", this.asked.join());
  }

  @TestMethod
  @TestData("handling", "end", false)
  @TestData("handling", "close", false)
  @TestData("listing", "end", false)
  @TestData("listing", "close", false)
  @TestData("listing", "round", true)
  @TestData("pausing", "end", false)
  @TestData("pausing", "close", false)
  public async waitsForNoListOnceTheCommandItsFirstWaitOrTheTurnEnds(step: string, how: string, expected: boolean): Promise<void> {
    const held = Promise.withResolvers<ReadonlySet<string>>();
    if (step === "handling")
      this.unhandled.push(() => new Promise<void>(() => undefined));
    this.lists.push(step === "listing" ? held.promise : new Set());
    await this.startAsync("c-1", "npm test", "1");
    const moving = this.offer(0).move();
    await this.settleAsync();
    if (how === "end")
      await this.endAsync("c-1");
    else if (how === "round")
      await this.countAsync();
    else
      this.moves.close();
    const moved = await moving;
    if (step === "listing")
      held.reject(new Error("The list came too late."));
    await this.settleAsync();

    Assert.areEqual(expected, moved);
    Assert.areEqual(expected ? "npm test" : "", this.asked.join());
    Assert.areEqual(step === "handling" ? "" : "true", this.listSignals.map(t => t.aborted).join());
  }

  @TestMethod
  public async failsEveryMoveOfTheRoundWhenGoingOnFailsAndCanMoveThemAfterwards(): Promise<void> {
    await this.startAsync("c-1", "npm run dev");
    await this.startAsync("c-2", "npm test");
    const refusal = Promise.withResolvers<void>();
    this.answer = refusal.promise;
    const moving = [this.offer(0), this.offer(1)].map(t => Assert.throwsAsync(() => t.move(), Error));
    refusal.reject(new Error("refused"));
    const failures = await Promise.all(moving);
    this.answer = Promise.resolve();
    const moved = await this.offer(1).move();

    Assert.areEqual("refused,refused", failures.map(t => t.message).join());
    Assert.isTrue(moved);
    Assert.areEqual("npm run dev + npm test,npm run dev + npm test", this.asked.join());
  }

  @TestMethod
  public async goesOnAgainForACommandPolledWhileAnotherMoves(): Promise<void> {
    await this.startAsync("c-1", "npm run dev");
    await this.startAsync("c-2", "npm test");
    await this.countAsync();
    await this.passQuietAsync();
    const answer = Promise.withResolvers<void>();
    this.answer = answer.promise;
    const first = this.offer(2).move();
    await this.pollAsync("c-1");
    await this.passQuietAsync();
    const second = this.offer(3).move();
    await this.settleAsync();
    const during = this.asked.join();
    answer.resolve();

    Assert.areEqual(JSON.stringify([true, true]), JSON.stringify(await Promise.all([first, second])));
    Assert.areEqual("c-1,c-2,c-2,c-1", this.offers());
    Assert.areEqual(JSON.stringify(["npm test", "npm test,npm run dev"]), JSON.stringify([during, this.asked.join()]));
  }

  @TestMethod
  @TestData("tool", true)
  @TestData("round", true)
  @TestData("end", false)
  @TestData("close", false)
  public async goesOnOnlyOnceNoOtherToolRuns(how: string, expected: boolean): Promise<void> {
    await this.startAsync("c-1", "npm test");
    await this.sendAsync("item/started", { threadId: "t-1", item: { id: "tool", type: "mcpToolCall" } });
    const moving = this.offer(0).move();
    await this.sendAsync("item/started", { threadId: "t-1", item: { id: "r-1", type: "reasoning" } });
    await this.endAsync("r-1");
    await this.settleAsync();
    const early = this.asked.join();
    if (how === "tool")
      await this.endAsync("tool");
    else if (how === "round")
      await this.countAsync();
    else if (how === "end")
      await this.endAsync("c-1");
    else
      this.moves.close();

    Assert.areEqual(expected, await moving);
    Assert.areEqual(JSON.stringify(["", expected ? "npm test" : ""]), JSON.stringify([early, this.asked.join()]));
  }

  @TestMethod
  public async waitsForThePersonsAnswerBeforeItGoesOn(): Promise<void> {
    await this.startAsync("c-1", "npm test");
    const offered = this.offer(0);
    const held = Promise.withResolvers<string>();
    this.listener.heldDecision = held.promise;
    const asking = this.askAsync();
    const moving = offered.move();
    await this.settleAsync();
    const early = this.asked.join();
    held.resolve("accept");
    await asking;

    Assert.isTrue(await moving);
    Assert.areEqual(JSON.stringify(["", "npm test"]), JSON.stringify([early, this.asked.join()]));
  }

  @TestMethod
  public async namesTheCommandTheTurnWaitsOnPastItsFirstWait(): Promise<void> {
    const waited: string[] = [];
    const note = (): number => waited.push(this.moves.waitedOn.join());
    await this.startAsync("c-1", "npm run dev");
    await this.startAsync("c-2", "npm test");
    note();
    await this.countAsync();
    note();
    await this.pollAsync("c-1");
    note();
    await this.sendAsync("item/started", { threadId: "t-1", item: { id: "r-1", type: "reasoning" } });
    note();
    await this.endAsync("r-1");
    const held = Promise.withResolvers<string>();
    this.listener.heldDecision = held.promise;
    const asking = this.askAsync();
    note();
    held.resolve("accept");
    await asking;
    await this.passQuietAsync();
    await this.offerOf(this.listener, -1).move();
    note();
    await this.endAsync("c-2");
    note();

    Assert.areEqual(JSON.stringify(["", "c-2", "c-1", "", "", "c-2", ""]), JSON.stringify(waited));
  }

  @TestMethod
  public async takesNoneOfTheTurnsCommandsForAnEarlierTurnsCommandItPolls(): Promise<void> {
    const seen: string[] = [];
    const noteAsync = async (): Promise<void> => {
      await this.passQuietAsync();
      seen.push(`${this.moves.waitedOn.join()}:${this.offers()}`);
    };
    await this.startAsync("c-1", "npm test");
    await this.countAsync();
    await this.pollAsync("c-0");
    await noteAsync();
    await this.endAsync("c-0");
    await noteAsync();
    await this.pollAsync("c-0");
    await noteAsync();

    Assert.areEqual(JSON.stringify(["c-0:c-1", "c-1:c-1,c-1", "c-1:c-1,c-1,c-1"]), JSON.stringify(seen));
  }

  @TestMethod
  public async withdrawsItsOffersAndOffersNothingMoreOnceClosed(): Promise<void> {
    await this.startAsync("c-1", "npm test");
    this.moves.close();
    await this.startAsync("c-2", "npm run dev");
    await this.turn.handleServerRequest("item/commandExecution/requestApproval", JsonReader.fromValue({ threadId: "t-1", itemId: "c-2", command: "npm run dev" }),
      new AbortController().signal);

    Assert.areEqual(JSON.stringify(["c-1", "c-1", 0]), JSON.stringify([this.offers(), this.listener.settledCommands.join(), this.timer.pending]));
  }

  @TestMethod
  @TestData("ends")
  @TestData("endsUncounted")
  @TestData("endsWithoutOutput")
  @TestData("endsWithNullOutput")
  @TestData("endsDuring")
  @TestData("polledDuring")
  public async movesACommandByGoingOnInTheSameReplyAndWakesTheTeammateWhenItEnds(how: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MOVE: how });
    const listener = new RecordingTurnListener();
    const texts = (): readonly string[] => listener.details.filter(t => t.kind === DetailKind.Text).map(t => t.text);
    const record = listener.onTaskStartedAsync.bind(listener);
    const saidBeforeStart: number[] = [];
    listener.onTaskStartedAsync = start => {
      saidBeforeStart.push(texts().length);
      return record(start);
    };
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const moved = await listener.movables[0]?.move();
      const result = await running;
      await host.programs.untilAsync(() => listener.wakes.length === 1, "The moved command's end woke no one.");

      Assert.isTrue(moved === true);
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("turn-2", result.nativeTurnId);
      Assert.areEqual(1, listener.starts.length);
      Assert.areEqual(CoreResources.formatInstruction(InstructionKey.CodexMove, new Map(), new Map([[CoreResources.commandVariable, "\"npm run dev\""]])),
        texts().join("|"));
      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.taskStarts.map(t => t.taskId)));
      Assert.areEqual(JSON.stringify([0]), JSON.stringify(saidBeforeStart));
      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.wakes.map(t => t.taskId)));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("late")
  @TestData("fail")
  @TestData("unknown")
  public async movesACommandCodexListsLateOrCantListAsync(list: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_LIST: list });
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const moved = await this.offerOf(listener).move();
      const result = await running;

      Assert.areEqual(JSON.stringify([true, TurnOutcome.Completed, "turn-2"]), JSON.stringify([moved, result.outcome, result.nativeTurnId]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async movesTheCommandCodexReportsWithItsListTooAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_LIST: "joined" });
    const listener = new RecordingTurnListener();
    const handling = Promise.withResolvers<void>();
    listener.heldDetailText = Resources.formatPlanDetail(0, 1);
    listener.heldDetail = handling.promise;
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const moving = this.offerOf(listener).move();
      await host.programs.untilAsync(() => Object.isNull(listener.heldDetail), "The plan did not arrive with the list.");
      await setImmediate();
      handling.resolve();
      const moved = await moving;
      const result = await running;

      Assert.areEqual(JSON.stringify([true, "turn-2"]), JSON.stringify([moved, result.nativeTurnId]));
      Assert.areEqual(CoreResources.formatInstruction(InstructionKey.CodexMove, new Map(),
        new Map([[CoreResources.commandVariable, ["\"npm run dev\"", "\"npm test\""].join(Resources.listSeparator)]])), WaitingCodex.textOf(listener));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("unnamed", "JsonException")
  @TestData("broken", "AppServerException")
  public async leavesACommandWhereItIsWhenCodexsListCantBeReadAsync(list: string, expected: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_LIST: list });
    const listener = new RecordingTurnListener();
    const stop = new AbortController();
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, stop.signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const refusal = await Assert.throwsAsync(() => this.offerOf(listener).move(), Error);
      stop.abort();
      const result = await running;

      Assert.areEqual(JSON.stringify([expected, 0, "turn-1"]), JSON.stringify([refusal.name, listener.taskStarts.length, result.nativeTurnId]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async wakesNoOneForAMovedCommandTheTurnThatGoesOnPollsAndReads(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MOVE: "polledAfter" });
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      await listener.movables[0]?.move();
      const result = await running;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(JSON.stringify([[], ["server"]]), JSON.stringify([listener.wakes.map(t => t.taskId), listener.droppedTasks]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async goesOnOnceTheToolBesideTheCommandEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("movableBeside", host.createProvider()), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const moving = this.offerOf(listener).move();
      writeFileSync(host.directory.resolve("profile", "tool-release"), "");
      const result = await running;

      Assert.areEqual(JSON.stringify([true, TurnOutcome.Completed, "turn-2"]), JSON.stringify([await moving, result.outcome, result.nativeTurnId]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsTheReplyRunningWhenCodexRefusesTheInterruption(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INTERRUPT: "fail" });
    const listener = new RecordingTurnListener();
    const offers: boolean[] = [];
    listener.onSteerable = t => {
      offers.push(!Object.isNull(t));
    };
    let settled = false;
    const controller = new AbortController();
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, controller.signal).finally(() => {
        settled = true;
      });
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const refusal = await Assert.throwsAsync(() => this.offerOf(listener).move(), Error);
      const during = settled;
      const offered = JSON.stringify(offers);
      controller.abort();

      Assert.isTrue(refusal.message.includes("interrupt refused"), refusal.message);
      Assert.isFalse(during);
      Assert.areEqual(JSON.stringify([true, false, true]), offered);
      const result = await running;
      Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
      await host.programs.untilAsync(async () => await host.readTerminatesAsync(adapter, result) === JSON.stringify(["p-1"]), "The command that didn't move was not ended.");
      Assert.areEqual(0, listener.taskStarts.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsTheReplyAsItEndedWhenTheTurnCompletesBeforeTheInterruption(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INTERRUPT: "late" });
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const moved = await listener.movables[0]?.move();
      const result = await running;

      Assert.areEqual(JSON.stringify([true, TurnOutcome.Completed, "turn-1"]), JSON.stringify([moved, result.outcome, result.nativeTurnId]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsTheReplyWithCodexsReasonWhenItCantGoOn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MOVE: "refuse" });
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const refusal = await Assert.throwsAsync(() => this.offerOf(listener).move(), Error);
      const result = await running;

      Assert.isTrue(refusal.message.includes("turn refused"), refusal.message);
      Assert.areEqual(TurnOutcome.Failed, result.outcome);
      Assert.isTrue(result.error?.includes("turn refused") === true, String(result.error));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("listing", "accept", TurnOutcome.Interrupted)
  @TestData("interrupting", "accept", TurnOutcome.Interrupted)
  @TestData("starting", "accept", TurnOutcome.Interrupted)
  @TestData("starting", "endedNext", TurnOutcome.Completed)
  public async endsTheReplyWhenThePersonStopsItDuringAMoveUnlessItEndedByItself(step: string, interrupt: string, outcome: TurnOutcome): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MOVE: "hold", TEAMRUN_FAKE_CODEX_INTERRUPT: interrupt,
      TEAMRUN_FAKE_CODEX_LIST: step === "listing" ? "held" : "whole" });
    const listener = new RecordingTurnListener();
    const controller = new AbortController();
    if (step === "interrupting")
      listener.onSteerable = t => {
        if (Object.isNull(t))
          controller.abort();
      };
    try {
      const running = adapter.runTurn(host.createRequest("movable", host.createProvider()), listener, controller.signal);
      await host.programs.untilAsync(() => listener.movables.length === 1, "The command was not offered.");
      const moving = this.offerOf(listener).move();
      if (step === "listing")
        await host.programs.untilAsync(() => existsSync(host.directory.resolve("profile", "list")), "Codex was not asked for its list.");
      else if (step === "starting")
        await host.programs.untilAsync(() => existsSync(host.directory.resolve("profile", "move-held")), "The reply did not try to go on.");
      if (step !== "interrupting")
        controller.abort();
      await moving;
      const result = await running;

      Assert.areEqual(outcome, result.outcome);
      Assert.areEqual(step === "starting" ? "turn-2" : "turn-1", result.nativeTurnId);
    }
    finally {
      writeFileSync(host.directory.resolve("profile", "list-release"), "");
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData("unread", "Also check the docs|image.png|")
  @TestData("read", "")
  public async givesTheTurnThatGoesOnEachSteeredMessageCodexHadntRead(steering: string, carried: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STEER: steering });
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.movables.length === 1 && offers.length === 1, "The command was not offered.");
      const taken = await offers[0]?.(new TurnSteer("Also check the docs", [new MessageAttachment("image.png", "image/png", 1, "image.png")]));
      await this.offerOf(listener).move();
      await running;

      Assert.isTrue(taken === true);
      Assert.areEqual(`${carried}${CoreResources.formatInstruction(InstructionKey.CodexMove, new Map(), new Map([[CoreResources.commandVariable, "\"npm run dev\""]]))}`,
        WaitingCodex.textOf(listener));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @Timeout(120_000)
  @TestData(false)
  @TestData(true)
  public async movesACommandARealCodexWaitsOnAndWakesItWithTheOutputAsync(isPolled: boolean): Promise<void> {
    await using codex = await WaitingCodex.startAsync(isPolled);
    const running = codex.run(new AbortController().signal);
    await codex.untilWaitingAsync(running);
    const moved = await codex.listener.movables.at(-1)?.move();
    const result = await running;
    const before = [codex.listener.taskEnds.length, WaitingCodex.textOf(codex.listener)];
    codex.endCommand();
    const reply = await codex.host.programs.resultAsync(codex.woken, "The moved command's end started no turn.");

    Assert.areEqual(JSON.stringify([true, TurnOutcome.Completed]), JSON.stringify([moved, result.outcome]), String(result.error));
    Assert.areEqual(JSON.stringify([0, "Went on."]), JSON.stringify(before));
    Assert.areEqual(1, codex.listener.starts.length);
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "Read the result."]), JSON.stringify([reply.outcome, WaitingCodex.textOf(codex.follower)]),
      String(reply.error));
    Assert.isTrue(codex.conversations.some(t => t.includes("> Command done")), codex.conversations.at(-1));
  }

  @TestMethod
  @Timeout(120_000)
  @TestData(false)
  @TestData(true)
  public async keepsAMessageSteeredIntoARealCodexExactlyOnceThroughAMoveAsync(isRead: boolean): Promise<void> {
    await using codex = await WaitingCodex.startAsync(isRead);
    const answered = Promise.withResolvers<void>();
    if (isRead)
      codex.firstAnswer = answered.promise;
    const steerable = Promise.withResolvers<(steer: TurnSteer) => Promise<boolean>>();
    codex.listener.onSteerable = t => {
      if (!Object.isNull(t))
        steerable.resolve(t);
    };
    const running = codex.run(new AbortController().signal);
    const steer = await steerable.promise;
    if (!isRead)
      await codex.untilWaitingAsync(running);
    const taken = await steer(new TurnSteer("Also check the docs", []));
    answered.resolve();
    if (isRead)
      await codex.untilWaitingAsync(running);
    const readBefore = codex.conversations.some(t => t.includes("Also check the docs"));
    const moved = await codex.listener.movables.at(-1)?.move();
    const result = await running;
    const last = String(codex.conversations.at(-1));

    Assert.areEqual(JSON.stringify([true, isRead, true, TurnOutcome.Completed]), JSON.stringify([taken, readBefore, moved, result.outcome]), String(result.error));
    Assert.isTrue(last.includes("has moved to the background"), last);
    Assert.areEqual(2, last.split("Also check the docs").length, last);
  }

  private record(commands: ReadonlyMap<string, string>): Promise<void> {
    this.asked.push([...commands.values()].join(" + "));
    return this.answer;
  }

  private offers(): string {
    return this.listener.movables.map(t => t.toolUseId).join();
  }

  private offer(index: number): MovableCommand {
    return this.offerOf(this.listener, index);
  }

  private offerOf(listener: RecordingTurnListener, index: number = 0): MovableCommand {
    const command = listener.movables.at(index);
    if (Object.isUndefined(command))
      throw new Error("The command was not offered.");
    return command;
  }

  private list(signal: AbortSignal): Promise<ReadonlySet<string> | null> {
    this.listSignals.push(signal);
    const listed = this.lists.shift();
    if (Object.isUndefined(listed))
      throw new Error("The commands were listed once more than expected.");
    return Promise.resolve(listed);
  }

  private startAsync(id: string, command: string, processId: string | null = null): Promise<void> {
    return this.sendAsync("item/started", { threadId: "t-1", item: { id, type: "commandExecution", command, processId, status: "inProgress" } });
  }

  private endAsync(id: string): Promise<void> {
    return this.sendAsync("item/completed", { threadId: "t-1", item: { id } });
  }

  private askAsync(): Promise<unknown> {
    return this.turn.handleServerRequest("item/commandExecution/requestApproval", JsonReader.fromValue({ threadId: "t-1", itemId: "c-1", command: "npm test" }),
      new AbortController().signal);
  }

  private countAsync(): Promise<void> {
    return this.sendAsync("thread/tokenUsage/updated", { threadId: "t-1" });
  }

  private async sendAsync(method: string, params: object): Promise<void> {
    const reader = JsonReader.parse(JSON.stringify(params));
    await this.moves.handleNotificationAsync(method, reader);
    await new CodexMoveEnds(this.moves).handleNotificationAsync(method, reader);
  }

  private pollAsync(id: string): Promise<void> {
    return this.sendAsync("item/commandExecution/terminalInteraction", { threadId: "t-1", itemId: id, processId: "1", stdin: "" });
  }

  private passQuietAsync(): Promise<void> {
    this.timer.advance(Resources.codexPollQuiet);
    return this.settleAsync();
  }

  private async settleAsync(): Promise<void> {
    for (let turn = 0; turn < 20; turn++)
      await Promise.resolve();
  }
}
