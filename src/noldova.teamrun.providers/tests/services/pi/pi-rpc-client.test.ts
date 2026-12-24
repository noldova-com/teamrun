/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { PassThrough } from "node:stream";
import type { JsonReader } from "@noldova/context.json";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PiRpcClient, PiRpcException, ProcessCommand, Resources, StartedProcess } from "@noldova/teamrun.providers";

import { GivenProcessStarter } from "../../fixtures/given-process-starter.fixture.js";
import { HeldProcessStarter } from "../../fixtures/held-process-starter.fixture.js";
import { PiTestHost } from "../../fixtures/pi-test-host.fixture.js";
import type { ProgramRecorder } from "../../fixtures/program-recorder.fixture.js";

@TestClass
export class PiRpcClientTests {
  @TestMethod
  public async showsTheErrorOfATestThatFailsBeforeItStopsItsClient(): Promise<void> {
    const recorders: ProgramRecorder[] = [];

    const failure = await Assert.throwsAsync(async () => {
      await using host = PiTestHost.withProcesses();
      recorders.push(host.programs);
      const client = host.createClient();
      client.start(null);
      await client.request("get_state", {}, 5000);
      throw new Error("The test failed early.");
    }, Error);

    Assert.areEqual("The test failed early.", failure.message);
    Assert.areEqual("1 1", recorders.map(t => `${t.started.length} ${t.closed.length}`).join(","));
  }

  @TestMethod
  public async answersCommandsWithTheirDataRefusalsWithTheirReasonAndSilenceWithATimeout(): Promise<void> {
    await using host = PiTestHost.withProcesses();
    const client = host.createClient();
    const unstarted = host.createClient();

    await unstarted.stop();
    client.start(null);
    const state = await client.request("get_state", {}, 5000);
    const empty = await client.request("set_thinking_level", { level: "high" }, 5000);
    const refused = await Assert.throwsAsync(() => client.request("bogus", {}, 5000), PiRpcException);
    const silent = await Assert.throwsAsync(() => client.request("refuse-silently", {}, 5000), PiRpcException);
    const timedOut = await Assert.throwsAsync(() => client.request("never", {}, 50), PiRpcException);
    const twice = Assert.throws(() => client.start(null), PiRpcException);
    await client.stop();
    await client.stop();
    const stopped = await Assert.throwsAsync(() => client.request("get_state", {}, 5000), PiRpcException);
    client.send({ type: "abort" });
    const exit = await client.waitForExit();

    Assert.areEqual("medium", state.readString("thinkingLevel"));
    Assert.areEqual("{}", JSON.stringify(empty.toJson()));
    Assert.areEqual("Pi refused bogus: Unknown command: bogus.", refused.message);
    Assert.areEqual("Pi refused refuse-silently: it gave no reason.", silent.message);
    Assert.areEqual(Resources.formatPiTimedOut("never"), timedOut.message);
    Assert.areEqual(Resources.piAlreadyStarted, twice.message);
    Assert.areEqual(Resources.formatPiNotRunning("get_state"), stopped.message);
    Assert.areEqual(0, exit.code);
    Assert.isFalse(client.isAlive);
    Assert.isFalse(unstarted.isAlive);
    Assert.areEqual(JSON.stringify(["teamrun-1", "teamrun-2"]), JSON.stringify(host.records.slice(1, 3).map(t => t["id"])));
  }

  @TestMethod
  public async goesOnReadingWhenTheEventHandlerThrows(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_TURN: "extras" });
    const client = host.createClient();

    client.start(() => { throw new Error("The handler failed."); });
    await client.request("prompt", { message: "Go" }, 5000);
    await host.programs.untilFromOneAsync(() => client.handlerFailureCount > 1, "The handler did not fail twice.");
    const state = await client.request("get_state", {}, 5000);
    await client.stop();

    Assert.isNotNull(state);
  }

  @TestMethod
  public async countsAnEventWhoseHandlersPromiseRejectsAndGoesOnReading(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_TURN: "extras" });
    const client = host.createClient();

    client.start(() => Promise.reject(new Error("The handler failed.")));
    await client.request("prompt", { message: "Go" }, 5000);
    await host.programs.untilFromOneAsync(() => client.handlerFailureCount > 1, "The handler did not fail twice.");
    const state = await client.request("get_state", {}, 5000);
    await client.stop();

    Assert.isNotNull(state);
  }

  @TestMethod
  public async cancelsAnExtensionsDialogsWithoutAHandlerAndLeavesItsOtherRequests(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_TURN: "extras" });
    const client = host.createClient();

    client.start(null);
    await client.request("prompt", { message: "Go" }, 5000);
    await host.programs.untilFromOneAsync(() => host.commands("extension_ui_response").length === 2, "Pi did not get 2 extension_ui_response commands.");
    await client.request("get_state", {}, 5000);
    await client.stop();

    Assert.areEqual(JSON.stringify([["ui-2", true], ["ui-5", true]]), JSON.stringify(host.commands("extension_ui_response").map(t => [t["id"], t["cancelled"]])));
  }

  @TestMethod
  public async handsOnAToolCallThatNestsDeeperThanItReadsWithTheRestLeftOut(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_TURN: "deep" });
    const client = host.createClient();
    const events: JsonReader[] = [];

    client.start(event => {
      events.push(event);
    });
    await client.request("prompt", { message: "Go" }, 5000);
    await host.programs.untilFromOneAsync(() => events.some(t => t.readString("type") === "agent_settled"), "The client did not get agent_settled.");
    await client.stop();

    const call = events.find(t => t.readString("type") === "tool_execution_start");
    Assert.isTrue(JSON.stringify(call?.toJson()).includes("Nested more than 64 levels deep, so TeamRun left the rest out."));
  }

  @TestMethod
  public async splitsRecordsOnLineFeedsOnlyAndSkipsBlankAndUnreadableLines(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_TURN: "extras" });
    const client = host.createClient();
    const events: JsonReader[] = [];

    client.start(event => {
      events.push(event);
    });
    await client.request("prompt", { message: "Go" }, 5000);
    await host.programs.untilFromOneAsync(() => events.some(t => t.readString("type") === "agent_settled"), "The client did not get agent_settled.");
    await client.stop();

    const types = events.map(t => t.readString("type"));
    const deltas = events.filter(t => t.readString("type") === "message_update").map(t => t.readObject("assistantMessageEvent").readString("delta"));
    Assert.areEqual("one two", deltas[0]);
    Assert.isTrue(types.includes("response"));
    Assert.isFalse(types.some(t => t.length === 0));
  }

  @TestMethod
  public async failsWhatItWaitsForWhenPiExitsAndNamesWhatPiWroteToStderr(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_TURN: "exit" });
    const client = host.createClient();

    client.start(null);
    const waiting = Assert.throwsAsync(() => client.request("never", {}, 5000), PiRpcException);
    await client.request("prompt", { message: "Go" }, 5000);
    const failure = await waiting;
    const exit = await client.waitForExit();

    Assert.areEqual(3, exit.code);
    Assert.areEqual(Resources.formatPiExited(3, null, client.stderr), failure.message);
  }

  @TestMethod
  public async exitsWithPiWhileAProgramPiLeftHoldsItsOutput(): Promise<void> {
    const starter = new HeldProcessStarter();
    const client = new PiRpcClient(new ProcessCommand("pi", []), {}, null, starter, 50);
    client.start(null);
    const waiting = Assert.throwsAsync(() => client.request("get_state", {}, 5000), PiRpcException);
    await once(starter.started, "spawn");

    starter.end(3, String.empty, "The last words.");
    const exit = await client.waitForExit();
    const failure = await waiting;

    Assert.areEqual(3, exit.code);
    Assert.areEqual(Resources.formatPiExited(3, null, "The last words."), failure.message);
  }

  @TestMethod
  public async joinsALineSplitAcrossChunksFailsWhatItWaitsForWhenAPisLineOutgrowsTheMessageSizeLimitAndStopsItAgainAfterItsStopFails(): Promise<void> {
    await using host = PiTestHost.withProcesses();
    const started = new StartedProcess();
    const output = new PassThrough();
    const stops: string[] = [];
    const client = new PiRpcClient(new ProcessCommand("pi", []), host.environment, null, new GivenProcessStarter(started), 50);
    client.start(null);
    started.attach(7, new PassThrough(), output, new PassThrough(), () => {
      stops.push("stop");
      return stops.length === 1 ? Promise.reject(new Error("The stop failed.")) : Promise.resolve();
    });
    const answered = client.request("get_state", {}, 5000);
    const answer = JSON.stringify({ id: "teamrun-1", type: "response", command: "get_state", success: true, data: { thinkingLevel: "low" } });
    output.write(answer.slice(0, 10));
    await new Promise(resolve => setImmediate(resolve));
    output.write(`${answer.slice(10)}\n`);
    const state = await answered;
    const waiting = Assert.throwsAsync(() => client.request("get_state", {}, 5000), PiRpcException);

    output.write("x".repeat(16 * 1024 * 1024 + 1));
    const failure = await waiting;
    output.write(`${JSON.stringify({ id: "teamrun-2", type: "response", command: "get_state", success: true, data: {} })}\n`);
    await host.programs.untilFromOneAsync(() => stops.length === 1, "Pi was not stopped.");
    const refused = await Assert.throwsAsync(() => client.request("get_state", {}, 5000), PiRpcException);
    await client.stop();

    Assert.areEqual("low", state.readString("thinkingLevel"));
    Assert.areEqual(Resources.piMessageTooLarge, failure.message);
    Assert.areEqual(Resources.formatPiNotRunning("get_state"), refused.message);
    Assert.areEqual(Resources.piMessageTooLarge, client.stopReason);
    Assert.areEqual(2, stops.length);
  }

  @TestMethod
  public async handsItsExitOnlyToTheLastExitHandlerAndAtOnceToOneSetAfterItExited(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_TURN: "exit" });
    const client = host.createClient();
    const seen: string[] = [];

    client.start(null);
    client.listenForExit(() => seen.push("first"));
    client.listenForExit(exit => seen.push(`second ${String(exit.code)}`));
    await client.request("prompt", { message: "Go" }, 5000);
    await client.waitForExit();
    client.listenForExit(null);
    client.listenForExit(exit => seen.push(`late ${String(exit.code)}`));

    Assert.areEqual(JSON.stringify(["second 3", "late 3"]), JSON.stringify(seen));
  }

  @TestMethod
  public async endsAPiThatOutlivesTheGraceAfterItsInputClosesAndWritesNothingOnceInputHasClosed(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_STAY: "1" });
    const client = host.createClient(["--mode", "rpc"], 50);

    client.start(null);
    await client.request("get_state", {}, 5000);
    const stopping = client.stop();
    client.send({ type: "never" });
    await stopping;
    await client.waitForExit();

    Assert.isFalse(client.isAlive);
    Assert.isFalse(host.records.some(t => t["type"] === "never"));
  }

  @TestMethod
  public async failsItsCommandsWhenPiCannotStart(): Promise<void> {
    await using host = PiTestHost.withProcesses();
    const client = new PiRpcClient(new ProcessCommand(host.directory.resolve("missing-pi"), []), host.environment, null, host.starter, 50);

    client.start(null);
    await host.programs.untilFromOneAsync(() => !client.isAlive, "The client is still alive.");
    const failure = await Assert.throwsAsync(() => client.request("get_state", {}, 5000), PiRpcException);

    Assert.areEqual(Resources.formatPiNotRunning("get_state"), failure.message);
  }
}
