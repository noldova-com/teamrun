/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IPermissionRequest, type IToolCallPermissions, PermissionDecision, PermissionOutcome, ToolCall, ToolFailureException }
  from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandAsk, type ISenderCommands, type ISenderTokens } from "@noldova/teamrun.core";
import { BackgroundTask, BackgroundTaskStatus, type CommandStartParams, ErrorCode } from "@noldova/teamrun.protocol";
import { CommandStartTool } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class CommandStartToolTests {
  @TestMethod
  public async asksThePersonOnItsOwnCallWhatCoreAsksThenStartsAndMarksSending(): Promise<void> {
    const commands = new ScriptedCommands();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const call = CommandStartToolTests.callOf("s1", permissions);

    const result = await CommandStartToolTests.toolOf(commands).handleAsync(call);

    Assert.areEqual(JSON.stringify([["teamrun.runInBackground", "c1", "Run a command in the background", "High", ["AllowOnce", "Deny"],
      [["Command", "Code", "npm run build"], ["Folder", "Code", "/work/app"], ["What it's for", "AgentText", "Build the app"]]]]),
    JSON.stringify(permissions.requests.map(t => [t.action, t.subject, t.title, t.risk, t.options, t.details.map(u => [u.label, u.kind, u.value])])));
    Assert.areEqual(JSON.stringify([["token-1", "npm run build", "Build the app", "allowed"]]),
      JSON.stringify(commands.started.map(t => [t.senderToken, t.command, t.description, commands.outcome])));
    Assert.isTrue(call.hasMarkedSending);
    const content = result.content.at(0);
    Assert.isDefined(content);
    Assert.areEqual(JSON.stringify(ScriptedCommands.task.toJson()), content.value);
    Assert.areEqual("teamrun:teamrun_run_in_background", content.origin);
  }

  @TestMethod
  public async asksNothingForACommandThatNeedsNoAnswerAndMarksTheCallBeforeItStarts(): Promise<void> {
    const commands = new ScriptedCommands();
    commands.needsAnswer = false;
    const permissions = new ScriptedPermissions(() => PermissionDecision.Denied);
    const call = CommandStartToolTests.callOf("s1", permissions);

    const result = await CommandStartToolTests.toolOf(commands).handleAsync(call);

    Assert.areEqual(JSON.stringify([0, "allowed", true]), JSON.stringify([permissions.requests.length, commands.outcome, call.hasMarkedSending]));
    Assert.areEqual(JSON.stringify(ScriptedCommands.task.toJson()), result.content.at(0)?.value);
  }

  @TestMethod
  public async movesTheCallsDeadlineOutByTheWholeTimeThePersonTakesToAnswer(): Promise<void> {
    const clock = new ManualClock(1_000);
    const permissions = new LatePermissions(clock, 300_000);
    const call = new ToolCall("s1", "c1/t1", {}, { command: "npm run build", description: "Build the app" }, 31_000, new AbortController().signal,
      permissions, () => clock.now);
    const commands = new ScriptedCommands();

    await CommandStartToolTests.toolOf(commands).handleAsync(call);

    Assert.areEqual(JSON.stringify([331_000, 301_000, "allowed"]), JSON.stringify([call.deadline, clock.now, commands.outcome]));
  }

  @TestMethod
  public async startsNothingThePersonDidntAllowAndPassesOnTheirAnswer(): Promise<void> {
    const commands = new ScriptedCommands();
    const call = CommandStartToolTests.callOf("s1", new ScriptedPermissions(() => PermissionDecision.Denied));

    const failure = await Assert.throwsAsync(() => CommandStartToolTests.toolOf(commands).handleAsync(call), ToolFailureException);

    Assert.areEqual("Denied", failure.failure.code);
    Assert.areEqual(JSON.stringify(["refused", false]), JSON.stringify([commands.outcome, call.hasMarkedSending]));
  }

  @TestMethod
  public async refusesASessionWhoseTurnHasEndedAndPassesOnCoresFailureAskingNothing(): Promise<void> {
    const commands = new ScriptedCommands();
    commands.failure = new ServiceException(ErrorCode.Unauthorized, "This chat's mode changes nothing.", ["c1"]);
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const tool = CommandStartToolTests.toolOf(commands);
    const ended = CommandStartToolTests.callOf("s2", permissions);

    const gone = await Assert.throwsAsync(() => tool.handleAsync(ended), ToolFailureException);
    const refused = await Assert.throwsAsync(() => tool.handleAsync(CommandStartToolTests.callOf("s1", permissions)), ToolFailureException);

    Assert.areEqual("Refused This call's turn has ended, so it can't start a background command.", `${gone.failure.code} ${gone.failure.message}`);
    Assert.areEqual("OutcomeUncertain teamrun.unauthorized This chat's mode changes nothing.",
      `${refused.failure.code} ${refused.failure.moduleCode} ${refused.failure.message}`);
    Assert.areEqual(JSON.stringify([1, 0, false]), JSON.stringify([commands.started.length, permissions.requests.length, ended.hasMarkedSending]));
  }

  private static toolOf(commands: ScriptedCommands): CommandStartTool {
    return new CommandStartTool("teamrun", new SessionTokens(), commands);
  }

  private static callOf(session: string, permissions: IToolCallPermissions): ToolCall {
    return new ToolCall(session, "c1/t1", {}, { command: "npm run build", description: "Build the app" }, 30_000, new AbortController().signal, permissions);
  }
}

class SessionTokens implements ISenderTokens {
  public senderTokenOf(session: string): string | null {
    return session === "s1" ? "token-1" : null;
  }
}

class ScriptedCommands implements ISenderCommands {
  public static readonly task: BackgroundTask = new BackgroundTask("task-1", "c1", "m1", "claude", "npm run build", BackgroundTaskStatus.Running, null,
    "2026-12-12T00:00:00.000Z", null, "");

  public readonly started: CommandStartParams[] = [];
  public failure: ServiceException | null = null;
  public outcome: string = "unasked";
  public needsAnswer: boolean = true;

  public async startAskedCommandAsync(params: CommandStartParams, signal: AbortSignal,
    askAsync: (ask: CommandAsk) => Promise<void>): Promise<BackgroundTask> {
    signal.throwIfAborted();
    this.started.push(params);
    if (!Object.isNull(this.failure))
      throw this.failure;
    this.outcome = "refused";
    await askAsync(new CommandAsk("c1", params.command, "/work/app", params.description, this.needsAnswer));
    this.outcome = "allowed";
    return ScriptedCommands.task;
  }
}

class ManualClock {
  public now: number;

  public constructor(now: number) {
    this.now = now;
  }
}

class LatePermissions implements IToolCallPermissions {
  private readonly clock: ManualClock;
  private readonly late: number;

  public constructor(clock: ManualClock, late: number) {
    this.clock = clock;
    this.late = late;
  }

  public readonly requests: IPermissionRequest[] = [];

  public requestAsync(request: IPermissionRequest): Promise<PermissionOutcome> {
    this.requests.push(request);
    this.clock.now += this.late;
    return Promise.resolve(new PermissionOutcome(PermissionDecision.AllowedOnce));
  }
}
