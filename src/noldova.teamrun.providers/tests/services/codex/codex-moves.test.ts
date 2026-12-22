/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { existsSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod, Timeout } from "@noldova/context.testing";
import { type MovableCommand, Resources as CoreResources, TurnOutcome, WakeTurn } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { DetailKind, InstructionKey, ObservedSettings } from "@noldova/teamrun.protocol";
import { CodexItemReader, CodexMoves, CodexTurn, Deadline, DeltaStream, ProcessCommand, ProviderTimings, Resources } from "@noldova/teamrun.providers";

import { CodexTestHost } from "../../fixtures/codex-test-host.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { ScriptedResponsesServer } from "../../fixtures/scripted-responses-server.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class CodexMovesTests {
  private readonly timer: ManualTimer = new ManualTimer();
  private readonly listener: RecordingTurnListener = new RecordingTurnListener();
  private readonly turn: CodexTurn = new CodexTurn("t-1", this.listener, new ObservedSettings("codex", null, null, null), new CodexItemReader(),
    new DeltaStream(this.listener, 1));
  private readonly asked: string[] = [];
  private answer: Promise<void> = Promise.resolve();
  private readonly moves: CodexMoves = new CodexMoves(this.turn, this.listener, t => new Deadline(this.timer, Resources.codexPollQuiet, t),
    t => this.record("go on", t), t => this.record("tell", t));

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
    const asking = this.turn.handleServerRequest("item/commandExecution/requestApproval", JsonReader.fromValue({ threadId: "t-1", itemId: "c-1", command: "npm test" }),
      new AbortController().signal);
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
    const ending = this.offer(1).move();
    await this.endAsync("c-1");

    Assert.areEqual(JSON.stringify([true, false]), JSON.stringify([moved, await ending]));
    Assert.areEqual(JSON.stringify(["c-1", "c-1"]), JSON.stringify(afterTheMove));
    Assert.areEqual("c-1,c-1", polledAgain);
    Assert.areEqual("go on npm test,go on npm test", this.asked.join());
  }

  @TestMethod
  public async goesOnForALaterCommandWhileOneMovedInItsFirstWaitStillRuns(): Promise<void> {
    await this.startAsync("c-1", "npm run dev");
    await this.offer(0).move();
    await this.startAsync("c-2", "npm test");
    const moved = await this.offer(1).move();

    Assert.isTrue(moved);
    Assert.areEqual("c-1,c-2", this.offers());
    Assert.areEqual("go on npm run dev,go on npm test", this.asked.join());
  }

  @TestMethod
  public async goesOnOnceForTwoMovesAtTheSameTime(): Promise<void> {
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
    answer.resolve();

    Assert.areEqual(JSON.stringify([true, true]), JSON.stringify(await Promise.all([first, second])));
    Assert.areEqual("c-1,c-2,c-2,c-1", this.offers());
    Assert.areEqual("go on npm test", this.asked.join());
  }

  @TestMethod
  @TestData("round", true)
  @TestData("end", false)
  @TestData("close", true)
  public async onlyTellsTheModelWhileAnotherToolRunsAndCountsTheMoveOnceTheCommandLeavesItsFirstWait(how: string, expected: boolean): Promise<void> {
    await this.startAsync("c-1", "npm test");
    await this.sendAsync("item/started", { threadId: "t-1", item: { id: "tool", type: "mcpToolCall" } });
    let settled = false;
    const moving = this.offer(0).move().finally(() => {
      settled = true;
    });
    await this.settleAsync();
    const early = settled;
    if (how === "round")
      await this.countAsync();
    else if (how === "end")
      await this.endAsync("c-1");
    else
      this.moves.close();

    Assert.isFalse(early);
    Assert.areEqual(expected, await moving);
    Assert.areEqual("tell npm test", this.asked.join());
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
  public async movesACommandByGoingOnInTheSameReplyAndWakesTheTeammateWhenItEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MOVE: "ends" });
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("movable"), listener, new AbortController().signal);
      await Wait.until(() => listener.movables.length === 1, "The command was not offered.");
      const moved = await listener.movables[0]?.move();
      const result = await running;
      await Wait.until(() => listener.wakes.length === 1, "The moved command's end woke no one.");

      Assert.isTrue(moved === true);
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("turn-2", result.nativeTurnId);
      Assert.areEqual(1, listener.starts.length);
      Assert.areEqual(CoreResources.formatInstruction(InstructionKey.CodexMove, new Map(), new Map([[CoreResources.commandVariable, "\"npm run dev\""]])),
        listener.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join("|"));
      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.taskStarts.map(t => t.taskId)));
      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.wakes.map(t => t.taskId)));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async steersInsteadOfInterruptingWhileAnotherToolRuns(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("movableBeside"), listener, new AbortController().signal);
      await Wait.until(() => listener.details.length === 2, "The turn did not show both of its tools.");
      const moved = await listener.movables[0]?.move();
      const result = await running;

      Assert.areEqual(JSON.stringify([true, TurnOutcome.Completed, "turn-1"]), JSON.stringify([moved, result.outcome, result.nativeTurnId]));
      Assert.isTrue(listener.texts.at(-1)?.includes("has moved to the background") === true, listener.texts.join("|"));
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
      await Wait.until(() => listener.movables.length === 1, "The command was not offered.");
      const refusal = await Assert.throwsAsync(() => this.offerOf(listener).move(), Error);
      const during = settled;
      const offered = JSON.stringify(offers);
      controller.abort();

      Assert.isTrue(refusal.message.includes("interrupt refused"), refusal.message);
      Assert.isFalse(during);
      Assert.areEqual(JSON.stringify([true, false, true]), offered);
      Assert.areEqual(TurnOutcome.Interrupted, (await running).outcome);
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
      await Wait.until(() => listener.movables.length === 1, "The command was not offered.");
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
      await Wait.until(() => listener.movables.length === 1, "The command was not offered.");
      const refusal = await Assert.throwsAsync(() => this.offerOf(listener).move(), Error);
      const result = await running;

      Assert.isTrue(refusal.message.includes("turn refused"), refusal.message);
      Assert.areEqual(TurnOutcome.Failed, result.outcome);
      Assert.isTrue(result.error?.includes("turn refused") === true, String(result.error));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async stopsTheReplyWhenThePersonStopsItDuringAMove(isStarting: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MOVE: "hold" });
    const listener = new RecordingTurnListener();
    const controller = new AbortController();
    try {
      const running = adapter.runTurn(host.createRequest("movable", host.createProvider()), listener, controller.signal);
      await Wait.until(() => listener.movables.length === 1, "The command was not offered.");
      const moving = this.offerOf(listener).move();
      if (isStarting)
        await Wait.until(() => existsSync(host.directory.resolve("profile", "move-held")), "The reply did not try to go on.");
      controller.abort();
      await moving;
      const result = await running;

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
      Assert.areEqual(isStarting ? "turn-2" : "turn-1", result.nativeTurnId);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @Timeout(120_000)
  @TestData(false)
  @TestData(true)
  public async movesACommandARealCodexWaitsOnAndWakesItWithTheOutputAsync(isPolled: boolean): Promise<void> {
    await using host = new CodexTestHost();
    await using model = await ScriptedResponsesServer.start();
    const release = host.directory.resolve("release");
    writeFileSync(host.directory.resolve("wait.cjs"), "const { existsSync } = require('node:fs');\n"
      + "const wait = setInterval(() => { if (existsSync('release')) { console.log('Command done'); clearInterval(wait); } }, 50);\n");
    const call = (id: string, name: string, input: object): Record<string, unknown> => ({ type: "function_call", id: `fc_${id}`, call_id: `call_${id}`, name,
      arguments: JSON.stringify(input), status: "completed" });
    model.answer = (_tools, conversation) => {
      const session = /session ID (\d+)/.exec(conversation)?.[1];
      if (conversation.includes("Command done"))
        return Promise.resolve([model.text("Read the result.")]);
      if (conversation.includes("has moved to the background"))
        return Promise.resolve([model.text("Went on.")]);
      if (session !== undefined && isPolled)
        return Promise.resolve([call("poll", "write_stdin", { session_id: Number(session), chars: "", yield_time_ms: 60_000 })]);
      return Promise.resolve([call("run", "exec_command", { cmd: "node wait.cjs", yield_time_ms: isPolled ? 250 : 30_000 })]);
    };
    const provider = host.createProvider().withServerAddress(model.address);
    const adapter = host.createAdapter({ ...host.environment, PATH: process.env["PATH"] },
      new ProcessCommand(process.execPath, [createRequire(import.meta.url).resolve("@openai/codex/bin/codex.js")]), ProviderTimings.createDefault());
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);
    const texts = (from: RecordingTurnListener): string => from.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join("|");
    try {
      const running = adapter.runTurn(host.createRequest("Run it", provider, null, "fake-model", null, null, Resources.codexFullAccessMode), listener,
        AbortSignal.timeout(60_000));
      await Wait.untilOrSettled(() => {
        if (listener.taskStarts.length > 0)
          host.idleTimer.advance(Resources.codexPollQuiet);
        return listener.movables.length > (isPolled ? 1 : 0);
      }, running);
      const moved = await listener.movables.at(-1)?.move();
      const result = await running;
      const before = [listener.taskEnds.length, texts(listener)];
      writeFileSync(release, "");
      const reply = await Wait.within(woken, 30_000, () => "The moved command's end started no turn.");

      Assert.areEqual(JSON.stringify([true, TurnOutcome.Completed]), JSON.stringify([moved, result.outcome]), String(result.error));
      Assert.areEqual(JSON.stringify([0, "Went on."]), JSON.stringify(before));
      Assert.areEqual(1, listener.starts.length);
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "Read the result."]), JSON.stringify([reply.outcome, texts(follower)]), String(reply.error));
      Assert.isTrue(model.conversations.some(t => t.includes("> Command done")), model.conversations.at(-1));
    }
    finally {
      writeFileSync(release, "");
      await adapter.shutdown();
    }
  }

  private record(how: string, command: string): Promise<void> {
    this.asked.push(`${how} ${command}`);
    return this.answer;
  }

  private offers(): string {
    return this.listener.movables.map(t => t.toolUseId).join();
  }

  private offer(index: number): MovableCommand {
    return this.offerOf(this.listener, index);
  }

  private offerOf(listener: RecordingTurnListener, index: number = 0): MovableCommand {
    const command = listener.movables[index];
    if (Object.isUndefined(command))
      throw new Error("The command was not offered.");
    return command;
  }

  private startAsync(id: string, command: string): Promise<void> {
    return this.sendAsync("item/started", { threadId: "t-1", item: { id, type: "commandExecution", command, status: "inProgress" } });
  }

  private endAsync(id: string): Promise<void> {
    return this.sendAsync("item/completed", { threadId: "t-1", item: { id } });
  }

  private countAsync(): Promise<void> {
    return this.sendAsync("thread/tokenUsage/updated", { threadId: "t-1" });
  }

  private sendAsync(method: string, params: object): Promise<void> {
    return this.moves.handleNotificationAsync(method, JsonReader.parse(JSON.stringify(params)));
  }

  private pollAsync(id: string): Promise<void> {
    return this.sendAsync("item/commandExecution/terminalInteraction", { threadId: "t-1", itemId: id, processId: "1", stdin: "" });
  }

  private passQuietAsync(): Promise<void> {
    this.timer.advance(Resources.codexPollQuiet);
    return this.settleAsync();
  }

  private async settleAsync(): Promise<void> {
    for (let turn = 0; turn < 5; turn++)
      await Promise.resolve();
  }
}
