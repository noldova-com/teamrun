/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ProviderKindVersions, TurnOutcome, TurnRequest } from "@noldova/teamrun.core";
import { AuthStatus, BackgroundTaskStatus, DetailKind, Provider, ProviderAbility, RequestedSettings } from "@noldova/teamrun.protocol";
import { AcpAdapter, GeneralAcpAdapter, GeneralAcpAgent, type IProcessTree, ProcessCommand, Resources } from "@noldova/teamrun.providers";

import { AbilityChecks } from "../../fixtures/ability-checks/ability-checks.fixture.js";
import { TurnAbilityProbes } from "../../fixtures/ability-checks/turn-ability-probes.fixture.js";
import { AcpCommandCheck } from "../../fixtures/acp-command-check.fixture.js";
import { GrokTestHost } from "../../fixtures/grok-test-host.fixture.js";
import { LeavingProcessStarter } from "../../fixtures/leaving-process-starter.fixture.js";
import { LimitWaits } from "../../fixtures/limit-waits.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { TestProgram } from "../../fixtures/test-program.fixture.js";

@TestClass
export class GeneralAcpAdapterTests {
  @TestMethod
  public async passesAListedSlashCommandUnwrappedAndAnswersAnyOtherBeforeSendingIt(): Promise<void> {
    await using host = new GrokTestHost();
    const agent = new GeneralAcpAgent("devin", "Devin", host.command, {}, { ...host.environment, ...AcpCommandCheck.environment(host.directory.path) }, host.directory.path);
    await AcpCommandCheck.passesOnlyListedCommandsAsync(host.createAcpAdapter(agent), host.request("unused"), host.directory.path);
  }

  @TestMethod
  public async compactsOnlyWhenItListsCompactAndCountsItOnlyOnceTheAgentReportsTheCompaction(): Promise<void> {
    const run = async (commands: string, reports: string): Promise<string> => {
      await using host = new GrokTestHost();
      const prompts = join(host.directory.path, "prompts.txt");
      const agent = new GeneralAcpAgent("devin", "Devin", host.command, {}, { ...host.environment, TEAMRUN_FAKE_ACP_COMMANDS: commands, TEAMRUN_FAKE_ACP_PROMPTS: prompts,
        TEAMRUN_FAKE_ACP_COMPACT_ANSWER: "Summary written.", TEAMRUN_FAKE_ACP_COMPACT_REPORTS: reports }, host.directory.path);
      const adapter = host.createAcpAdapter(agent);
      const signal = new AbortController().signal;
      const session = (await adapter.runTurn(host.request("hello"), new RecordingTurnListener(), signal)).nativeSessionId;
      const listener = new RecordingTurnListener();
      const turn = await adapter.runTurn(new TurnRequest(null, host.directory.path, "/compact", host.request("hello").requested, session, [], null, null, {}, true),
        listener, signal);
      const sent = existsSync(prompts) && readFileSync(prompts, "utf8").includes(JSON.stringify({ text: "/compact" }));
      return JSON.stringify([turn.outcome, !Object.isNull(session) && turn.nativeSessionId === session, listener.texts, sent]);
    };

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, true, [Resources.formatContextCompacted("Devin"), "Summary written."], true]), await run("compact,review", "completed"));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, true, ["Summary written.", Resources.formatCompactionUnreported("Devin")], true]), await run("compact", ""));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, true, ["Summary written.", Resources.formatCompactionUnreported("Devin")], true]),
      await run("compact", "in_progress,failed"));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, true, [Resources.formatCommandUnlisted("Devin", "/compact", ["review"])], false]), await run("review", "completed"));
  }

  @TestMethod
  @TestData("saved", "plan", "ask,plan", "ask,plan", "sent", "mode=plan\n")
  @TestData("saved", "plan", "ask,plan", "omitted", "sent", "mode=plan\n")
  @TestData("saved", "ask", "ask,plan", "ask,plan", "sent", "")
  @TestData("saved", "gone", "ask,plan", "ask,plan", "unavailable", "")
  @TestData("saved", "plan", "ask,build", "ask,plan", "unavailable", "")
  @TestData("saved", "plan", "", "ask,plan", "unknown", "")
  @TestData("saved", "plan", "omitted", "ask,plan", "sent", "mode=plan\n")
  @TestData("saved", "plan", null, "ask,plan", "sent", "mode=plan\n")
  @TestData("saved", "plan", "omitted", "ask,build", "unavailable", "")
  @TestData("saved", "plan", "omitted", "omitted", "unknown", "")
  @TestData("saved", "plan", "omitted", null, "unknown", "")
  @TestData("saved", "plan", null, "", "unknown", "")
  @TestData("saved", "plan", "unreadable", "unreadable", "unknown", "")
  @TestData("missing", "plan", null, "ask,plan", "sent", "mode=plan\n")
  @TestData("missing", "plan", null, "ask,build", "unavailable", "")
  @TestData("missing", "plan", null, "omitted", "unknown", "")
  @TestData("missing", "plan", null, "", "unknown", "")
  @TestData(null, "plan", null, "ask,plan", "sent", "mode=plan\n")
  @TestData(null, "plan", null, "ask,build", "unavailable", "")
  @TestData(null, "plan", null, "omitted", "unknown", "")
  @TestData(null, "plan", null, null, "unknown", "")
  @TestData(null, "plan", null, "", "unknown", "")
  @TestData("saved", null, "ask,plan", "ask,plan", "sent", "")
  @TestData("saved", null, "plan,ask", "ask,plan", "sent", "mode=ask\n")
  @TestData("saved", null, "plan,ask", "omitted", "unknown", "")
  @TestData("saved", null, "plan,ask", null, "unknown", "")
  @TestData("saved", null, "plan,ask", "", "unknown", "")
  @TestData("saved", null, "plan", "ask,plan", "unavailable", "")
  @TestData("saved", null, "", "ask,plan", "unknown", "")
  @TestData("saved", null, "omitted", "omitted", "sent", "")
  @TestData("missing", null, null, "", "sent", "")
  @TestData(null, null, null, null, "sent", "")
  public async sendsAMessageOnlyWhenItsOwnSessionRunsInTheModeChosenForTheChat(resume: string | null, mode: string | null, resumed: string | null, created: string | null,
    ending: string, sets: string): Promise<void> {
    await using host = new GrokTestHost();
    const [prompts, changes] = ["prompts.txt", "sets.txt"].map(t => join(host.directory.path, t));
    const adapter = GeneralAcpAdapterTests.listing(host, resumed, created, { TEAMRUN_FAKE_ACP_PROMPTS: String(prompts), TEAMRUN_FAKE_ACP_SETS: String(changes) });
    const error = ending === "sent" ? null : ending === "unknown" ? Resources.formatModesUnknown("Devin")
      : Resources.formatModeUnavailable("Devin", mode ?? "ask");

    const result = await adapter.runTurn(host.request("hello", resume, null, null, null, mode), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([ending === "sent" ? TurnOutcome.Completed : TurnOutcome.Failed, error, ending === "sent", ending === "sent", sets]),
      JSON.stringify([result.outcome, result.error, result.isSent, existsSync(String(prompts)),
        existsSync(String(changes)) ? readFileSync(String(changes), "utf8") : String.empty]));
  }

  @TestMethod
  @TestData("ask", "mode=ask\n")
  @TestData("plan", "")
  public async putsASessionThatGoesOnWithNoModeChosenInTheDefaultItLearnsFromANewOne(standard: string, sets: string): Promise<void> {
    await using host = new GrokTestHost();
    const changes = join(host.directory.path, "sets.txt");
    const answerOf = (current: string): string => JSON.stringify({ currentModeId: current, availableModes: ["ask", "plan"].map(t => ({ id: t, name: t })) });
    const adapter = host.createAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, { ...host.environment, TEAMRUN_FAKE_ACP_SETS: changes,
      TEAMRUN_FAKE_ACP_RESUMED_MODES: answerOf("plan"), TEAMRUN_FAKE_ACP_MODES: answerOf(standard) }, host.directory.path));

    const result = await adapter.runTurn(host.request("hello", "saved"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "saved", standard, sets]),
      JSON.stringify([result.outcome, result.nativeSessionId, adapter.defaultMode, existsSync(changes) ? readFileSync(changes, "utf8") : String.empty]));
  }

  @TestMethod
  public async refusesAModeItsSessionDoesntListOnEveryMessageAndGoesOnInOneItLists(): Promise<void> {
    await using host = new GrokTestHost();
    const prompts = join(host.directory.path, "prompts.txt");
    const adapter = GeneralAcpAdapterTests.listing(host, "ask,build", "ask,build", { TEAMRUN_FAKE_ACP_PROMPTS: prompts });
    const run = async (mode: string): Promise<string> => {
      const result = await adapter.runTurn(host.request("hello", "saved", null, null, null, mode), new RecordingTurnListener(), new AbortController().signal);
      return JSON.stringify([result.outcome, result.nativeSessionId, result.error, result.isSent, existsSync(prompts)]);
    };
    const refused = JSON.stringify([TurnOutcome.Failed, "saved", Resources.formatModeUnavailable("Devin", "plan"), false, false]);

    const unread = await run("plan");
    const again = await run("plan");
    await adapter.listModels(null);
    const listed = `${adapter.descriptor.learnsModes} ${adapter.modes.map(t => t.id).join(",")}`;
    const known = await run("plan");
    const corrected = await run("build");

    Assert.areEqual([refused, refused, "true ask,build", refused].join("|"), [unread, again, listed, known].join("|"));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "saved", null, true, true]), corrected);
  }

  @TestMethod
  @TestData("saved", true)
  @TestData("missing", true)
  @TestData(null, true)
  @TestData("saved", false)
  @TestData("missing", false)
  @TestData(null, false)
  public async runsInAModeItsSessionListsOnlyOnceItsModelIsChosen(resume: string | null, listsAtFirst: boolean): Promise<void> {
    await using host = new GrokTestHost();
    const prompts = join(host.directory.path, "prompts.txt");
    const model = (current: string): JsonObject => ({ id: "model", name: "Model", category: "model", type: "select", currentValue: current,
      options: [{ value: "devin-a", name: "Devin A" }, { value: "devin-b", name: "Devin B" }] });
    const adapter = GeneralAcpAdapterTests.listing(host, "omitted", "omitted", { TEAMRUN_FAKE_ACP_PROMPTS: prompts,
      TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify([model("devin-a"), ...listsAtFirst ? [GeneralAcpAdapterTests.modeOption("ask")] : []]),
      TEAMRUN_FAKE_ACP_MODEL_OPTIONS: JSON.stringify([model("devin-b"), GeneralAcpAdapterTests.modeOption("ask", "plan")]) });

    const result = await adapter.runTurn(host.request("hello", resume, "devin-b", null, null, "plan"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, null, true, true]), JSON.stringify([result.outcome, result.error, result.isSent, existsSync(prompts)]));
  }

  @TestMethod
  @TestData("saved")
  @TestData("missing")
  @TestData(null)
  public async sendsNothingWhenTheAgentAnswersThatItsSessionStaysInAnotherMode(resume: string | null): Promise<void> {
    await using host = new GrokTestHost();
    const prompts = join(host.directory.path, "prompts.txt");
    const adapter = GeneralAcpAdapterTests.listing(host, "ask", "ask", { TEAMRUN_FAKE_ACP_PROMPTS: prompts, TEAMRUN_FAKE_ACP_SET_ANSWER: "unchanged",
      TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify([GeneralAcpAdapterTests.modeOption("ask", "plan")]) });

    const result = await adapter.runTurn(host.request("hello", resume, null, null, null, "plan"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.formatModeUnavailable("Devin", "plan"), false, false]),
      JSON.stringify([result.outcome, result.error, result.isSent, existsSync(prompts)]));
  }

  @TestMethod
  @TestData("saved", "plan", "ask")
  @TestData(null, "ask", "plan")
  public async sendsNothingWithNoModeChosenWhenItsSessionStaysOutOfTheDefault(resume: string | null, current: string,
    standard: string): Promise<void> {
    await using host = new GrokTestHost();
    const prompts = join(host.directory.path, "prompts.txt");
    const optionsOf = (mode: string): string => JSON.stringify([{ ...GeneralAcpAdapterTests.modeOption("ask", "plan"), currentValue: mode }]);
    const agent = new GeneralAcpAgent("devin", "Devin", host.command, {}, { ...host.environment, TEAMRUN_FAKE_ACP_PROMPTS: prompts,
      TEAMRUN_FAKE_ACP_SET_ANSWER: "unchanged", TEAMRUN_FAKE_ACP_OPTIONS: optionsOf(Object.isNull(resume) ? current : standard),
      TEAMRUN_FAKE_ACP_RESUMED_OPTIONS: optionsOf(current) }, host.directory.path);
    if (Object.isNull(resume))
      agent.readSession(JsonReader.parse(`{"configOptions":${optionsOf(standard)}}`));
    const adapter = host.createAcpAdapter(agent);

    const result = await adapter.runTurn(host.request("hello", resume), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.formatModeUnavailable("Devin", standard), false, false]),
      JSON.stringify([result.outcome, result.error, result.isSent, existsSync(prompts)]));
  }

  @TestMethod
  public async countsAMessageAsNotSentWhenTheAgentRefusesTheModeChosenForTheChat(): Promise<void> {
    await using host = new GrokTestHost();
    const prompts = join(host.directory.path, "prompts.txt");
    const adapter = GeneralAcpAdapterTests.listing(host, "omitted", "ask,plan", { TEAMRUN_FAKE_ACP_PROMPTS: prompts, TEAMRUN_FAKE_ACP_SET_MODE: "fail" });

    const result = await adapter.runTurn(host.request("hello", "saved", null, null, null, "plan"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "saved", true, false, false]),
      JSON.stringify([result.outcome, result.nativeSessionId, result.error?.includes("Mode refused"), result.isSent, existsSync(prompts)]));
  }

  @TestMethod
  public async stopsAReplyWhileItAsksForTheAgentsModes(): Promise<void> {
    await using host = new GrokTestHost();
    const prompts = join(host.directory.path, "prompts.txt");
    const adapter = host.createAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, { ...host.environment, TEAMRUN_FAKE_ACP_NEW: "hold",
      TEAMRUN_FAKE_ACP_PROMPTS: prompts }, host.directory.path));
    const stop = new AbortController();

    const running = adapter.runTurn(host.request("hello", "saved", null, null, null, "plan"), new RecordingTurnListener(), stop.signal);
    await host.programs.untilAsync(() => existsSync(join(host.directory.path, "new-held.txt")), "The agent was never asked for a new session.");
    stop.abort();
    const result = await running;
    writeFileSync(join(host.directory.path, "new-released.txt"), String.empty);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "saved", false, false]),
      JSON.stringify([result.outcome, result.nativeSessionId, result.isSent, existsSync(prompts)]));
  }

  @TestMethod
  public async runsTheAgentsCommandsInItsTerminalsAndFollowsOneThatOutlivesItsToolCallUntilItsStop(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = host.createRealTreeAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, host.environment, host.directory.path));
    const listener = GeneralAcpAdapterTests.running();

    try {
      const turn = await adapter.runTurn(host.request("terminal-background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskOutputs.some(t => t.text.includes("ready")), "The terminal's output never reached its task.");
      const [start] = listener.taskStarts;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1, true, 0]),
        JSON.stringify([turn.outcome, listener.taskStarts.length, start?.command.startsWith(process.execPath) ?? false, listener.taskEnds.length]));
      await start?.stop();
      await host.programs.reachAsync(() => listener.taskEnds.length === 1, "The stopped terminal's task never ended.");
      Assert.areEqual(JSON.stringify([[start?.taskId, BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async stopsATerminalByItsOwnStopWhenItsTreeCannotBeEnded(): Promise<void> {
    await using host = new GrokTestHost();
    const asked: number[] = [];
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(), endLeftovers: () => Promise.resolve(),
      endOwnTree: processId => { asked.push(processId); return Promise.resolve(false); } };
    const adapter = new AcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, host.environment, host.directory.path), host.info,
      host.programs.wrap(host.starter), host.timings, host.timer, null, null, tree);
    const listener = GeneralAcpAdapterTests.running();

    try {
      await adapter.runTurn(host.request("terminal-background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskOutputs.some(t => t.text.includes("ready")), "The terminal's output never reached its task.");
      await listener.taskStarts[0]?.stop();
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The stopped terminal's task never ended.");
      Assert.areEqual(JSON.stringify([1, BackgroundTaskStatus.Stopped]), JSON.stringify([asked.length, listener.taskEnds[0]?.status]));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async answersAWaitedTerminalsExitAndOutputAndFollowsNoTerminalThatEndedWithinItsToolCall(): Promise<void> {
    const waited = GeneralAcpAdapterTests.running();
    const [created, exit, output, released] = await GeneralAcpAdapterTests.answersOfAsync("terminal-wait", waited);
    Assert.areEqual(JSON.stringify([true, { exitCode: 3, signal: null }, "fixture done", false, { exitCode: 3, signal: null }, {}, 0]),
      JSON.stringify([!Object.isUndefined(created?.readOptionalString("terminalId")), exit?.toJson(), output?.readString("output").trim(), output?.readBoolean("truncated"),
        output?.readObject("exitStatus").toJson(), released?.toJson(), waited.taskStarts.length]));
  }

  @TestMethod
  public async killsATerminalTheAgentAsksToKillAndFollowsNoTerminalThatEndedWithinItsToolCall(): Promise<void> {
    const killed = GeneralAcpAdapterTests.running();
    const [, running, kill, ended, freed] = await GeneralAcpAdapterTests.answersOfAsync("terminal-kill", killed);
    Assert.areEqual(JSON.stringify([false, {}, true, {}, 0]),
      JSON.stringify([running?.hasField("exitStatus"), kill?.toJson(), ended?.hasField("exitCode"), freed?.toJson(), killed.taskStarts.length]));
  }

  @TestMethod
  public async answersATerminalWhoseCommandIsMissing(): Promise<void> {
    const [made, failed, said, dropped] = await GeneralAcpAdapterTests.answersOfAsync("terminal-missing");
    if (process.platform === "win32")
      Assert.areEqual(JSON.stringify([-32602, Resources.formatCommandNotOnPath("teamrun-missing-command")]),
        JSON.stringify([made?.readNullableInteger("code"), made?.readString("message")]));
    else
      Assert.areEqual(JSON.stringify([true, { exitCode: null, signal: null }, true, {}]), JSON.stringify([!Object.isUndefined(made?.readOptionalString("terminalId")),
        failed?.toJson(), said?.readString("output").includes("ENOENT"), dropped?.toJson()]));
  }

  @TestMethod
  public async answersATerminalRequestWhoseOptionalFieldsAreNull(): Promise<void> {
    const [opened, stopped, closed, unbound] = await GeneralAcpAdapterTests.answersOfAsync("terminal-nulls");
    Assert.areEqual(JSON.stringify([true, {}, true, {}]), JSON.stringify([!Object.isUndefined(opened?.readOptionalString("terminalId")), stopped?.toJson(),
      closed?.hasField("exitCode"), unbound?.toJson()]));
  }

  @TestMethod
  public async cutsATerminalsOutputAtItsLimitAndRefusesItOnceReleased(): Promise<void> {
    const [, , cut, , gone] = await GeneralAcpAdapterTests.answersOfAsync("terminal-released");
    Assert.areEqual(JSON.stringify(["é\n", true, -32602, true]),
      JSON.stringify([cut?.readString("output"), cut?.readBoolean("truncated"), gone?.readNullableInteger("code"), gone?.readString("message").startsWith("TeamRun has no terminal ")]));
  }

  @TestMethod
  public async refusesATerminalOutsideTheChatsFolder(): Promise<void> {
    const [outside] = await GeneralAcpAdapterTests.answersOfAsync("terminal-outside");
    Assert.areEqual(JSON.stringify([-32602, true]),
      JSON.stringify([outside?.readNullableInteger("code"), outside?.readString("message").includes("only inside the chat's folder")]));
  }

  @TestMethod
  public async refusesATerminalForASessionOtherThanTheTurns(): Promise<void> {
    const [other] = await GeneralAcpAdapterTests.answersOfAsync("terminal-other");
    Assert.areEqual(JSON.stringify([-32602, true]),
      JSON.stringify([other?.readNullableInteger("code"), other?.readString("message").includes("other than the turn's")]));
  }

  @TestMethod
  public async followsAQuietTerminalTheAgentReleasesUntilItEndsStopped(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = host.createRealTreeAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, host.environment, host.directory.path));
    const listener = GeneralAcpAdapterTests.running();

    try {
      await adapter.runTurn(host.request("terminal-follow-release"), listener, new AbortController().signal);
      await host.programs.reachAsync(() => listener.taskEnds.length === 1, "The released terminal's task never ended.");
      Assert.areEqual(JSON.stringify([1, 0, BackgroundTaskStatus.Stopped]),
        JSON.stringify([listener.taskStarts.length, listener.taskOutputs.length, listener.taskEnds[0]?.status]));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAFollowedTerminalThatExitsByItselfAfterItsLastOutputCompletedOnZeroAndFailedOtherwise(): Promise<void> {
    const run = async (code: string): Promise<string> => {
      await using host = new GrokTestHost();
      const adapter = host.createRealTreeAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, host.environment, host.directory.path));
      const listener = GeneralAcpAdapterTests.running();
      const tailBeforeEnd: boolean[] = [];
      const recordEndAsync = listener.onTaskEndedAsync.bind(listener);
      listener.onTaskEndedAsync = end => {
        tailBeforeEnd.push(listener.taskOutputs.map(t => t.text).join("").endsWith("finished\n"));
        return recordEndAsync(end);
      };
      try {
        await adapter.runTurn(host.request("terminal-finish"), listener, new AbortController().signal);
        writeFileSync(host.directory.resolve("finish.txt"), code);
        await host.programs.reachAsync(() => listener.taskEnds.length === 1, "The finished terminal's task never ended.");
        return JSON.stringify([listener.taskEnds[0]?.status, listener.taskEnds[0]?.exitCode, tailBeforeEnd]);
      }
      finally {
        await adapter.shutdown();
      }
    };

    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Completed, 0, [true]]), await run("0"));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Failed, 3, [true]]), await run("3"));
  }

  @TestMethod
  public async endsACommandWithItsFirstProcessAndTheForkedChildThatHoldsItsOutputWithTheChat(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = host.createAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, host.environment, host.directory.path),
      new LeavingProcessStarter(host.starter, host.realTree()), host.timings, null, host.timer, host.elapsedIdleTimer, host.realTree());
    const listener = GeneralAcpAdapterTests.running();

    try {
      await adapter.runTurn(host.request("terminal-fork"), listener, new AbortController().signal);
      const [, child, root] = /child (\d+) root (\d+)/u.exec(listener.taskOutputs.map(t => t.text).join("")) ?? [];
      const [childId, rootId] = [TestProgram.idOf(child), TestProgram.idOf(root)];
      writeFileSync(join(host.directory.path, "finish.txt"), "0");
      await host.programs.untilAsync(() => !TestProgram.runs(rootId), "The command's first process never exited.");
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The forked command's task never ended.");
      await adapter.shutdown();
      await host.programs.untilAsync(() => !TestProgram.runs(childId), "The forked child still ran after the chat's end.");
      Assert.areEqual(JSON.stringify([[false, true], BackgroundTaskStatus.Completed]), JSON.stringify([listener.taskStarts.map(t => t.isLeft), listener.taskEnds[0]?.status]));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData("complete")
  @TestData("terminal-wait")
  public async keepsWhatAnEndedCommandLeftThroughALaterTurnOfTheSessionAndEndsItWithTheSession(later: string): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = host.createAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, host.environment, host.directory.path),
      new LeavingProcessStarter(host.starter, host.realTree()), host.timings, null, host.timer, host.idleTimer, host.realTree());
    const listener = GeneralAcpAdapterTests.running();

    try {
      const first = await adapter.runTurn(host.request("terminal-fork"), listener, new AbortController().signal);
      const childId = TestProgram.idOf(/child (\d+)/u.exec(listener.taskOutputs.map(t => t.text).join(""))?.[1]);
      writeFileSync(join(host.directory.path, "finish.txt"), "0");
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The forked command's task never ended.");
      const agents = host.programs.started.length;
      for (let turn = 0; turn < 2; turn++)
        await adapter.runTurn(host.request(later, first.nativeSessionId), listener, new AbortController().signal);
      const kept = [host.programs.started.length - agents, TestProgram.runs(childId)];
      if (later === "complete") {
        await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.idleLimit]), "The session was not kept for the idle limit.");
        host.idleTimer.advance(host.timings.idleLimit);
      }
      else
        await adapter.shutdown();
      await host.programs.reachAsync(() => !TestProgram.runs(childId), "The forked child still ran after the session's end.");

      Assert.areEqual(JSON.stringify([later === "complete" ? 0 : 2, true]), JSON.stringify(kept));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async stopsItsTerminalsWhenTheAgentEndsAndAtShutdownEvenWhenEndingTheirTreesFails(): Promise<void> {
    await using host = new GrokTestHost();
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(), endLeftovers: () => Promise.resolve(),
      endOwnTree: processId => { TestProgram.end(processId); return Promise.reject(new Error("The listing failed.")); } };
    const adapter = new AcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, host.environment, host.directory.path), host.info,
      host.programs.wrap(host.starter), host.timings, host.timer, null, null, tree);
    const listener = GeneralAcpAdapterTests.running();

    try {
      await adapter.runTurn(host.request("terminal-agent-exit"), listener, new AbortController().signal).catch(() => null);
      await host.programs.reachAsync(() => listener.taskEnds.length === 1, "The terminal's task never ended with its agent.");
      await adapter.runTurn(host.request("terminal-background"), listener, new AbortController().signal);
      await adapter.shutdown();
      await host.programs.reachAsync(() => listener.taskEnds.length === 2, "The terminal's task never ended at shutdown.");
      Assert.areEqual(JSON.stringify([2, BackgroundTaskStatus.Stopped, BackgroundTaskStatus.Stopped]),
        JSON.stringify([listener.taskStarts.length, ...listener.taskEnds.map(t => t.status)]));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async offersTerminalsOnlyToAnAddedAgent(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const adapter = host.createAdapter();

    try {
      await adapter.runTurn(host.request("terminal-background"), listener, new AbortController().signal);
      Assert.areEqual(JSON.stringify(["no terminals", 0]), JSON.stringify([listener.texts.join(""), listener.taskStarts.length]));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async offersItsAgentsInstallOnlyWhenItHasOne(): Promise<void> {
    await using host = new GrokTestHost();
    const agent = new GeneralAcpAgent("devin", "Devin", new ProcessCommand("devin", ["acp"]), {}, {}, "home");
    const installation = { unavailable: null, missingTool: null, isInstalled: false, readVersions: () => Promise.resolve(ProviderKindVersions.unknown),
      install: () => Promise.resolve("folder") };

    const installed = new GeneralAcpAdapter(agent, installation, host.info, host.starter, host.timings);
    const local = new GeneralAcpAdapter(agent, null, host.info, host.starter, host.timings);

    Assert.isInstanceOf(installed, AcpAdapter);
    Assert.areEqual("devin", installed.descriptor.id);
    Assert.isTrue(installed.installation === installation);
    Assert.isUndefined(local.installation);
  }

  @TestMethod
  public async doesOnItsDoubleWhatItsAbilityRowSays(): Promise<void> {
    await using host = new GrokTestHost();
    const options = [{ id: "model", name: "Model", category: "model", type: "select", currentValue: "devin-a", options: [{ value: "devin-a", name: "Devin A" }] },
      { id: "effort", name: "Thinking", category: "thought_level", type: "select", currentValue: "high", options: [{ value: "low" }, { value: "high" }] },
      { id: "mode", name: "Mode", category: "mode", type: "select", currentValue: "ask", options: [{ value: "ask", name: "Ask" }, { value: "yolo", name: "YOLO" }] }];
    const capabilities = { agentCapabilities: { loadSession: true, promptCapabilities: { image: true }, mcpCapabilities: { http: true } } };
    const agent = new GeneralAcpAgent("devin", "Devin", host.command, {}, { ...host.environment, TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify(options),
      TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities), TEAMRUN_FAKE_ACP_COMMANDS: "compact", TEAMRUN_FAKE_ACP_COMPACT_REPORTS: "completed" }, host.directory.path);
    const installation = { unavailable: null, missingTool: null, isInstalled: true, readVersions: () => Promise.resolve(ProviderKindVersions.unknown),
      install: () => Promise.resolve("folder") };
    const adapter = new GeneralAcpAdapter(agent, installation, host.info, host.programs.wrap(host.starter), host.stoppingTimings);
    const provider = new Provider("d", "devin", "Work", host.directory.resolve("profile"), AuthStatus.Unknown, null, null, null, null, "t");
    const turns = new TurnAbilityProbes(adapter, (prompt, resume, attachments) => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("devin", null, null), resume, attachments), host.directory.path);

    try {
      await AbilityChecks.runAsync(adapter.descriptor, {
        [ProviderAbility.ExtraFolders]: AbilityChecks.extraFolders,
        ...AbilityChecks.surface(adapter, provider, () => adapter.listModels(provider)),
        [ProviderAbility.UnrestrictedMode]: AbilityChecks.listsModes(() => adapter.listModels(provider)),
        ...turns.probes({ [ProviderAbility.Questions]: "elicitation", [ProviderAbility.PlanChecklist]: "plan", [ProviderAbility.ReplyUsage]: "usage",
          [ProviderAbility.SubAgentRows]: TurnAbilityProbes.plain, [ProviderAbility.BackgroundCommands]: "terminal-background",
          [ProviderAbility.GeneratedImages]: "generated-image", [ProviderAbility.PermissionCards]: "approve", [ProviderAbility.SteerTurn]: "cancel" }),
        ...turns.subAgents(TurnAbilityProbes.plain),
        [ProviderAbility.ApprovedTools]: () => turns.runsApprovedToolAsync({ title: TurnAbilityProbes.approvedTool,
          _meta: { "gemini-cli": { mcp: { server_name: "teamrun", tool_name: TurnAbilityProbes.approvedTool } } } }, true)
      });
    }
    finally {
      await adapter.shutdown();
    }
    const terminals = host.programs.started.filter(t => t.arguments.some(u => u.includes("setInterval")));

    Assert.isTrue(terminals.length > 0);
    Assert.areEqual(String.empty, terminals.filter(t => !t.hasExited).map(t => t.processId).join(","));
  }

  private static modeOption(...ids: readonly string[]): JsonObject {
    return { id: "mode", name: "Mode", category: "mode", type: "select", currentValue: "ask", options: ids.map(t => ({ value: t, name: t })) };
  }

  private static listing(host: GrokTestHost, resumed: string | null, created: string | null, environment: Readonly<Record<string, string>>): AcpAdapter {
    const answerOf = (modes: string | null): string => modes === "omitted" ? "omit" : JSON.stringify(Object.isNull(modes) || modes === "unreadable" ? modes
      : { currentModeId: modes.startsWith("plan") ? "plan" : "ask",
        availableModes: modes.split(",").filter(t => t.length > 0).map(t => ({ id: t, name: t })) });
    return host.createAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, { ...host.environment, ...environment,
      TEAMRUN_FAKE_ACP_RESUMED_MODES: answerOf(resumed), TEAMRUN_FAKE_ACP_MODES: answerOf(created) }, host.directory.path));
  }

  private static running(): RecordingTurnListener {
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.acpTerminalRunOption;
    return listener;
  }

  private static async answersOfAsync(prompt: string, listener: RecordingTurnListener = GeneralAcpAdapterTests.running()): Promise<readonly JsonReader[]> {
    await using host = new GrokTestHost();
    const adapter = host.createRealTreeAcpAdapter(new GeneralAcpAgent("devin", "Devin", host.command, {}, host.environment, host.directory.path));
    try {
      await adapter.runTurn(host.request(prompt), listener, new AbortController().signal);
      return JsonReader.parse(listener.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join("")).readObjectArray("answers");
    }
    finally {
      await adapter.shutdown();
    }
  }
}
