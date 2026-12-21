/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { SharedMcpFailureKind, TurnOutcome } from "@noldova/teamrun.core";
import { SharedMcpHeader, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";
import { Resources } from "@noldova/teamrun.providers";

import { HttpMcpServer } from "../../fixtures/http-mcp-server.fixture.js";
import { SharedChat } from "../../fixtures/shared-chat.fixture.js";
import { SharedMcpAnswers } from "../../fixtures/shared-mcp-answers.fixture.js";
import { StdioMcpServer } from "../../fixtures/stdio-mcp-server.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class LocalMcpServersTests {
  private static readonly TOOLS: readonly string[] = ["count", "tell_name", "picture", "shape", "hang", "die"];

  @TestMethod
  public async offersAStdioServersToolsAsksBeforeACallAndGivesItOnlyItsOwnValuesAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__tell_name", { name: "Ada" }));
    chat.listener.decisions.push("allow");

    const result = await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record)]);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify(LocalMcpServersTests.TOOLS.map(t => `mcp__notes__${t}`)),
      JSON.stringify(chat.server.toolNames(0).filter(t => t.startsWith("mcp__"))));
    Assert.areEqual(JSON.stringify(["mcp__notes__tell_name"]), JSON.stringify(chat.listener.asks.map(t => t.nativeKind)));
    const told = chat.toldAt(1);
    Assert.isTrue(told.endsWith("key saved-value; name Ada"), told);
    Assert.isFalse(told.includes("UNSHARED_PROBE"), told);
  }

  @TestMethod
  public async givesEachServerItsOwnValueAndNoneItDidntAskForAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__one__tell_name", { name: "Ada" }), SharedChat.call("mcp__two__tell_name", { name: "Ada" }));

    await chat.runAsync([StdioMcpServer.definitionOf("one", chat.record), StdioMcpServer.definitionOf("two", chat.record)],
      { mode: "allow-all", keys: { one: "first-value", two: "second-value" } });

    Assert.areEqual(JSON.stringify([[true, false], [false, true]]),
      JSON.stringify([1, 2].map(t => ["first-value", "second-value"].map(value => chat.toldAt(t).includes(value)))));
    Assert.isTrue(chat.toldAt(1).includes("SHARED_KEY"), chat.toldAt(1));
    Assert.isFalse([1, 2].some(t => chat.toldAt(t).includes("SHARED_TOKEN")), chat.toldAt(1));
  }

  @TestMethod
  public async showsNoSavedValueToTheModelTheChatOrTheSessionFileAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using refusing = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__count"), SharedChat.call("mcp__web__count"), SharedChat.call("mcp__notes__die"));
    refusing.refusal = 401;
    chat.listener.decisions.push("allow", "allow", "allow");

    await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record), web.definitionOf("web"), refusing.definitionOf("locked")]);

    const shown = JSON.stringify([chat.server.bodies, chat.listener.details, chat.listener.asks, chat.listener.sharedFailures, chat.sessions()]);
    Assert.areEqual(JSON.stringify([1, 3]), JSON.stringify([chat.listener.sharedFailures.length, chat.listener.asks.length]));
    Assert.areEqual(JSON.stringify(["Bearer saved-token blue"]), JSON.stringify([...new Set(web.callers)]));
    Assert.areEqual(JSON.stringify([]), JSON.stringify(["saved-value", "saved-token"].filter(t => shown.includes(t))));
  }

  @TestMethod
  public async callsAnHttpServerWithItsHeadersAndBearerValueAndEndsItsSessionAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__count"));

    await chat.runAsync([web.definitionOf("web")], { mode: "allow-all" });
    await chat.adapter.shutdown();

    Assert.areEqual(0, chat.listener.asks.length);
    Assert.areEqual("count 1", chat.toldAt(1));
    Assert.areEqual(JSON.stringify(["Bearer saved-token blue"]), JSON.stringify([...new Set(web.callers)]));
    Assert.areEqual(1, web.countOf("DELETE"));
    Assert.isFalse(chat.sessions().includes("saved-token"));
  }

  @TestMethod
  public async sendsNoHeaderForAnHttpServerThatNamesNoneAndRunsNoCallThePersonDeniedAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__count"));
    chat.listener.decisions.push("deny");

    await chat.runAsync([web.definitionOf("web", false)]);

    Assert.areEqual("The person denied this.", chat.toldAt(1));
    Assert.areEqual(0, web.countOf("tools/call"));
    Assert.areEqual(JSON.stringify(["undefined undefined"]), JSON.stringify([...new Set(web.callers)]));
  }

  @TestMethod
  public async sendsAnEmptyHeaderForAVariableThatIsSetNowhereAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync({ text: "Done." });
    const server = new SharedMcpServerDefinition("web", SharedMcpTransport.Http, null, [], [], web.definitionOf("web").url,
      [new SharedMcpHeader("X-Team", "SHARED_UNSET")], null);

    await chat.runAsync([server]);

    Assert.areEqual(JSON.stringify(["undefined "]), JSON.stringify([...new Set(web.callers)]));
  }

  @TestMethod
  public async sendsNothingToAnotherAddressAServerRedirectsToAsync(): Promise<void> {
    await using other = await HttpMcpServer.startAsync();
    await using moved = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync({ text: "Done." });
    moved.movedTo = other.definitionOf("other").url;

    const result = await chat.runAsync([moved.definitionOf("moved")]);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(1, moved.countOf("initialize"));
    Assert.areEqual(JSON.stringify([]), JSON.stringify(other.requests));
    Assert.areEqual(JSON.stringify([["moved", SharedMcpFailureKind.Connection]]),
      JSON.stringify(chat.listener.sharedFailures.map(t => [t.server, t.kind])));
  }

  @TestMethod
  public async keepsAServerBetweenTurnsAndConnectsAgainWhenItsValueChangesAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__count"), { text: "One." }, SharedChat.call("mcp__notes__count"), { text: "Two." },
      SharedChat.call("mcp__notes__count"), { text: "Three." });
    const servers = [StdioMcpServer.definitionOf("notes", chat.record)];

    const first = await chat.runAsync(servers, { mode: "allow-all" });
    await chat.runAsync(servers, { mode: "allow-all", resume: first.nativeSessionId });
    await chat.runAsync(servers, { mode: "allow-all", resume: first.nativeSessionId, key: "another-value" });

    Assert.areEqual(JSON.stringify(["count 1", "count 2", "count 1"]), JSON.stringify([1, 3, 5].map(t => chat.toldAt(t))));
    const [earlier, later] = StdioMcpServer.startsOf(chat.record);
    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify([earlier, later].map(t => StdioMcpServer.isRunning(Number(t)))));
  }

  @TestMethod
  public async closesAServerTakenAwayAndOffersItsToolsNoMoreAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "One." }, { text: "Two." });

    const first = await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record)]);
    await chat.runAsync([], { resume: first.nativeSessionId });

    Assert.areEqual(JSON.stringify([LocalMcpServersTests.TOOLS.length, 0]),
      JSON.stringify([0, 1].map(t => chat.server.toolNames(t).filter(name => name.startsWith("mcp__")).length)));
    Assert.isFalse(StdioMcpServer.isRunning(Number(StdioMcpServer.startsOf(chat.record)[0])));
  }

  @TestMethod
  public async closesAChatsServersAfterTheIdleLimitAndWhenTheChatClosesAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "One." }, { text: "Two." });
    const servers = [StdioMcpServer.definitionOf("notes", chat.record)];

    const first = await chat.runAsync(servers);
    chat.timer.advance(Resources.idleLimit - 1);
    const kept = StdioMcpServer.isRunning(Number(StdioMcpServer.startsOf(chat.record)[0]));
    chat.timer.advance(1);
    await Wait.until(() => !StdioMcpServer.isRunning(Number(StdioMcpServer.startsOf(chat.record)[0])), "The idle server didn't end.", 20_000);
    await chat.runAsync(servers, { resume: first.nativeSessionId });
    await chat.adapter.closeSessions([String(first.nativeSessionId), "unknown"]);

    Assert.isTrue(kept);
    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify(StdioMcpServer.startsOf(chat.record).map(t => StdioMcpServer.isRunning(t))));
    Assert.areEqual(0, chat.timer.pending);
  }

  @TestMethod
  public async endsAServerThatStaysOnOnceItsInputEndsAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "One." });

    await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record, StdioMcpServer.DEAF)]);
    await chat.adapter.shutdown();

    Assert.isFalse(StdioMcpServer.isRunning(Number(StdioMcpServer.startsOf(chat.record)[0])));
  }

  @TestMethod
  public async leavesOutServersThatDontConnectSaysWhyAndGoesOnWithTheRestAsync(): Promise<void> {
    await using refusing = await HttpMcpServer.startAsync();
    await using closed = await HttpMcpServer.startAsync();
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync({ text: "Done." });
    refusing.refusal = 401;
    closed.refusal = 500;
    const missing = new SharedMcpServerDefinition("missing", SharedMcpTransport.Stdio, chat.directory.resolve("no-such-program"), [], [], null, [], null);

    const result = await chat.runAsync([refusing.definitionOf("locked"), closed.definitionOf("broken"), missing, web.definitionOf("web")]);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([["p1", "Fake", "locked", SharedMcpFailureKind.SignIn],
      ["p1", "Fake", "broken", SharedMcpFailureKind.Connection], ["p1", "Fake", "missing", SharedMcpFailureKind.Connection]]),
    JSON.stringify(chat.listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server, t.kind])));
    Assert.areEqual(LocalMcpServersTests.TOOLS.length, chat.server.toolNames(0).filter(t => t.startsWith("mcp__web__")).length);
  }

  @TestMethod
  public async leavesOutAServerThatCantStartBecauseTheChatsFolderIsGoneAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Done." });
    rmSync(chat.directory.path, { recursive: true });

    const result = await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record)]);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([["notes", SharedMcpFailureKind.Connection]]), JSON.stringify(chat.listener.sharedFailures.map(t => [t.server, t.kind])));
    Assert.areEqual(1, chat.starter.processes.length);
  }

  @TestMethod
  public async namesLocalModelsInAFailureOfAChatWithoutAProviderAsync(): Promise<void> {
    await using refusing = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync();
    refusing.refusal = 401;
    mkdirSync(chat.models.resolve("models"));
    writeFileSync(chat.models.resolve("models", "Tiny-Q4_0.gguf"), "model");

    await chat.runAsync([refusing.definitionOf("locked")], { providerless: true });

    Assert.areEqual(JSON.stringify([["local", "Local models", "locked"]]),
      JSON.stringify(chat.listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server])));
  }

  @TestMethod
  @TestData(StdioMcpServer.SILENT, 3000)
  @TestData(StdioMcpServer.FLOODS, 30_000)
  public async givesUpOnAServerThatNeverAnswersOrFloodsItsOutputAsync(habit: string, limit: number): Promise<void> {
    await using chat = await SharedChat.startWithConnectLimitAsync(limit, { text: "Done." });

    const result = await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record, habit)]);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([["p1", "Fake", "notes", SharedMcpFailureKind.Connection]]),
      JSON.stringify(chat.listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server, t.kind])));
    Assert.isFalse(StdioMcpServer.startsOf(chat.record).some(t => StdioMcpServer.isRunning(t)));
  }

  @TestMethod
  public async takesAServerThatOffersNoToolsAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync({ text: "Done." });
    web.offersTools = false;

    await chat.runAsync([web.definitionOf("web")]);

    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([web.countOf("tools/list"), chat.listener.sharedFailures.length]));
  }

  @TestMethod
  public async connectsAgainInTheNextTurnAfterAServerEndsDuringACallAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__die"), { text: "One." }, SharedChat.call("mcp__notes__count"), { text: "Two." });
    const servers = [StdioMcpServer.definitionOf("notes", chat.record)];

    const first = await chat.runAsync(servers, { mode: "allow-all" });
    await chat.runAsync(servers, { mode: "allow-all", resume: first.nativeSessionId });

    Assert.isTrue(chat.toldAt(1).includes("Connection closed"), chat.toldAt(1));
    Assert.areEqual("count 1", chat.toldAt(3));
    Assert.areEqual(2, StdioMcpServer.startsOf(chat.record).length);
  }

  @TestMethod
  public async connectsAgainInTheNextTurnAfterAnHttpServerRefusesACallAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__count"), { text: "One." }, SharedChat.call("mcp__web__count"), { text: "Two." });
    const servers = [web.definitionOf("web")];
    web.refusal = 404;
    web.refusedMethod = "tools/call";
    web.deleteStatus = 500;

    const first = await chat.runAsync(servers, { mode: "allow-all" });
    web.refusal = null;
    await chat.runAsync(servers, { mode: "allow-all", resume: first.nativeSessionId });

    Assert.isTrue(chat.toldAt(1).includes("Refused."), chat.toldAt(1));
    Assert.areEqual("count 1", chat.toldAt(3));
    Assert.areEqual(2, web.countOf("initialize"));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async showsAPictureOnlyToAModelThatSeesAndAStructuredResultAsTextAsync(sees: boolean): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__picture"), SharedChat.call("mcp__notes__shape"), { text: "Done." });
    chat.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 32768 }, modalities: { vision: sees } });

    await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record)], { mode: "allow-all" });

    Assert.areEqual(sees, JSON.stringify(chat.server.messages(1)).includes(SharedMcpAnswers.PICTURE));
    Assert.isTrue(chat.toldAt(2).includes("\"sides\":3"), chat.toldAt(2));
  }

  @TestMethod
  public async stopsACallThatIsRunningAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__hang"));
    const stop = new AbortController();

    const running = chat.runAsync([web.definitionOf("web")], { mode: "allow-all", signal: stop.signal });
    await Wait.until(() => web.countOf("tools/call") === 1, "The call didn't reach the server.", 20_000);
    stop.abort();

    Assert.areEqual(TurnOutcome.Interrupted, (await running).outcome);
  }

  @TestMethod
  public async stopsWhileAServerConnectsAndLeavesNoneRunningAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Done." });
    const stop = new AbortController();

    const running = chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record, StdioMcpServer.SILENT)], { signal: stop.signal });
    await Wait.until(() => StdioMcpServer.startsOf(chat.record).length === 1, "The server didn't start.", 20_000);
    stop.abort();

    Assert.areEqual(TurnOutcome.Interrupted, (await running).outcome);
    Assert.areEqual(0, chat.listener.sharedFailures.length);
    Assert.isFalse(StdioMcpServer.isRunning(Number(StdioMcpServer.startsOf(chat.record)[0])));
  }

  @TestMethod
  public async quitsWithoutWaitingForAnHttpServerThatHoldsItsSessionsEndAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync({ text: "Done." });
    web.holdsDelete = true;

    await chat.runAsync([web.definitionOf("web")]);
    await chat.adapter.shutdown();

    Assert.areEqual(1, web.countOf("DELETE"));
  }

  @TestMethod
  public async asksAnIsolatedQuestionWithoutTheServersAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Done." });

    await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record)], { isolated: true });

    Assert.isFalse(existsSync(chat.record));
  }

  @TestMethod
  public async takesEveryServerAndSavedValueButTeamRunsOwnTokenAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync();
    const withheld = new SharedMcpServerDefinition("notes", SharedMcpTransport.Stdio, "notes", [], ["TEAMRUN_SENDER_TOKEN"], null, [], null);

    Assert.isNull(chat.adapter.sharedServerUnavailable(StdioMcpServer.definitionOf("notes", chat.record)));
    Assert.isTrue(chat.adapter.sharedServerUnavailable(withheld)?.reason.includes("Local models") === true);
    Assert.isNull(chat.adapter.savedSecretsUnavailable());
  }
}
