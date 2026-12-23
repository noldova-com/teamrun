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
import { SharedMcpFailureKind, TurnOutcome, type TurnResult } from "@noldova/teamrun.core";
import { SharedMcpHeader, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";
import { Resources } from "@noldova/teamrun.providers";

import { HttpMcpServer } from "../../fixtures/http-mcp-server.fixture.js";
import { SharedChat } from "../../fixtures/shared-chat.fixture.js";
import { SharedMcpAnswers } from "../../fixtures/shared-mcp-answers.fixture.js";
import { StdioMcpServer } from "../../fixtures/stdio-mcp-server.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import type { ISharedTurnOptions } from "../../interfaces/i-shared-turn-options.js";

@TestClass
export class LocalMcpServersTests {
  private static readonly TOOLS: readonly string[] = ["count", "tell_name", "picture", "shape", "hang", "die", "say_hi_2", "say_hi", "grow"];
  private static readonly CONNECT_LIMIT: number = 30_000;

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
    Assert.isTrue(told.endsWith("key [saved value of SHARED_KEY]; name Ada"), told);
    Assert.isFalse(told.includes("UNSHARED_PROBE"), told);
    Assert.areEqual(JSON.stringify(["Ada saved-value"]), JSON.stringify(StdioMcpServer.toldOf(chat.record)));
  }

  @TestMethod
  public async givesEachServerItsOwnValueAndNoneItDidntAskForAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__one__tell_name", { name: "one" }), SharedChat.call("mcp__two__tell_name", { name: "two" }));

    await chat.runAsync([StdioMcpServer.definitionOf("one", chat.record), StdioMcpServer.definitionOf("two", chat.record)],
      { mode: "allow-all", keys: { one: "first-value", two: "second-value" } });

    Assert.areEqual(JSON.stringify(["one first-value", "two second-value"]), JSON.stringify(StdioMcpServer.toldOf(chat.record)));
    Assert.isTrue(chat.toldAt(1).includes("SHARED_KEY"), chat.toldAt(1));
    Assert.isFalse([1, 2].some(t => chat.toldAt(t).includes("SHARED_TOKEN")), chat.toldAt(1));
  }

  @TestMethod
  public async showsNoSavedValueToTheModelTheChatOrTheSessionFileAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using refusing = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__tell_name", { name: "Ada" }), SharedChat.call("mcp__notes__shape"),
      SharedChat.call("mcp__web__count"), SharedChat.call("mcp__notes__die"));
    refusing.refusal = 401;
    web.refusal = 403;
    web.refusedMethod = "tools/call";
    web.refusedText = `Refused saved-token, ${Buffer.from("saved-token").toString("base64")}.`;
    chat.listener.decisions.push("allow", "allow", "allow", "allow");

    await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record), web.definitionOf("web"), refusing.definitionOf("locked")]);

    const shown = JSON.stringify([chat.server.bodies, chat.listener.details, chat.listener.asks, chat.listener.sharedFailures, chat.sessions()]);
    Assert.areEqual(JSON.stringify([1, 4]), JSON.stringify([chat.listener.sharedFailures.length, chat.listener.asks.length]));
    Assert.areEqual(JSON.stringify(["Bearer saved-token blue"]), JSON.stringify([...new Set(web.callers)]));
    Assert.areEqual(JSON.stringify([]), JSON.stringify(["saved-value", "saved-token", Buffer.from("saved-token").toString("base64"),
      SharedMcpAnswers.CLIENT_ONLY].filter(t => shown.includes(t))));
    Assert.areEqual(JSON.stringify({ sides: 3, key: "[saved value of SHARED_KEY]" }), chat.toldAt(2));
    Assert.isTrue(chat.toldAt(3).endsWith("Refused [saved value of SHARED_TOKEN], [saved value of SHARED_TOKEN]."), chat.toldAt(3));
    Assert.isTrue(JSON.stringify(chat.server.bodies[0]).includes("Does count with [saved value of SHARED_KEY]."));
    Assert.isTrue(JSON.stringify(chat.server.bodies[0]).includes("\"examples\":[]"));
  }

  @TestMethod
  public async hidesASavedValueInEveryKindOfPartAServerSendsAndKeepsAnOrdinaryPictureAsync(): Promise<void> {
    const value = "SavedToken12";
    const label = "[saved value of SHARED_TOKEN]";
    const [encoded, second, third] = ["", "x", "xx"].map(t => Buffer.from(`${t}${value}`).toString("base64"));
    await using web = await HttpMcpServer.startAsync();
    await using refusing = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__count"), SharedChat.call("mcp__web__count"), SharedChat.call("mcp__web__count"),
      SharedChat.call("mcp__refusing__count"), { text: "Done." });
    chat.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 32768 }, modalities: { vision: true } });
    refusing.refusal = 403;
    refusing.refusedMethod = "tools/call";
    refusing.refusedText = `Refused ${value} ${String(encoded)}.`;
    const pictures = [value, encoded, second, third].map(t => ({ type: "image", data: String(t), mimeType: "image/png" }));
    web.answers.results.push(
      { content: [{ type: "text", text: `text ${value}` }, ...pictures, { type: "image", data: SharedMcpAnswers.PICTURE, mimeType: `image/${value}` },
        { type: "image", data: SharedMcpAnswers.PICTURE, mimeType: "image/png" }, { type: "audio", data: String(encoded), mimeType: `audio/${value}` },
        { type: "resource", resource: { uri: `file:///${value}`, text: `resource ${value}` } },
        { type: "resource", resource: { uri: `file:///${value}`, blob: String(encoded) } },
        { type: "resource_link", uri: `https://example.invalid/${value}`, name: value }] },
      { content: [], structuredContent: { key: value, encoded: String(encoded) } },
      { content: [{ type: "text", text: `failed ${value}` }], isError: true });

    await chat.runAsync([web.definitionOf("web"), refusing.definitionOf("refusing")], { mode: "allow-all", token: value });

    const told = chat.server.messages(4).filter(t => t["role"] === "tool").map(t => String(t["content"]));
    const left = "[image: left out, since it holds a saved value]";
    Assert.areEqual([`text ${label}`, left, left, left, left, left, "[image: shown in the next message]", "[audio: this model can't read this part]",
      `resource ${label}`, "[resource: this model can't read this part]", `[resource_link: https://example.invalid/${label}]`].join("\n"), told[0]);
    Assert.areEqual(JSON.stringify({ key: label, encoded: label }), told[1]);
    Assert.areEqual(`failed ${label}`, told[2]);
    Assert.isTrue(told[3]?.endsWith(`Refused ${label} ${label}.`) === true, told[3]);
    const shown = JSON.stringify([chat.server.bodies, chat.listener.details, chat.listener.asks, chat.sessions()]);
    Assert.areEqual(JSON.stringify([]), JSON.stringify([value, encoded, second, third].filter(t => shown.includes(String(t)))));
    const picture = `data:image/png;base64,${SharedMcpAnswers.PICTURE}`;
    Assert.areEqual(JSON.stringify([2, 2]), JSON.stringify([JSON.stringify(chat.server.messages(4)), chat.sessions()].map(t => t.split(picture).length)));
  }

  @TestMethod
  public async keepsAPictureThatHoldsAShortSavedValueByChanceAndLeavesOutOneThatIsTheValueAsync(): Promise<void> {
    const value = "us";
    const ordinary = [Buffer.from(`\u0001${value}\u0002picture`).toString("base64"), `AAAA${value}AA`];
    const same = [value, Buffer.from(value).toString("base64")];
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__count"), { text: "Done." });
    chat.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 32768 }, modalities: { vision: true } });
    web.answers.results.push({ content: [...ordinary, ...same].map(t => ({ type: "image", data: t, mimeType: "image/png" })) });

    await chat.runAsync([web.definitionOf("web")], { mode: "allow-all", token: value });

    const [kept, left] = ["[image: shown in the next message]", "[image: left out, since it holds a saved value]"];
    const told = chat.server.messages(1);
    Assert.areEqual([kept, kept, left, left].join("\n"), told.filter(t => t["role"] === "tool").map(t => String(t["content"])).join());
    Assert.areEqual("true true", ordinary.map(t => String(JSON.stringify(told).includes(`data:image/png;base64,${t}`))).join(" "));
  }

  @TestMethod
  public async offersToolAndArgumentNamesAndChoicesThatHoldASavedValueAsTheServerSendsThemAsync(): Promise<void> {
    const inputSchema = { type: "object", properties: { project: { type: "string", enum: ["project", "team"] } }, required: ["project"] };
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__open_project", { project: "project" }), { text: "Done." });
    web.answers.extraTools.push({ name: "open_project", inputSchema });
    web.answers.results.push({ content: [{ type: "text", text: "Opened project." }] });

    await chat.runAsync([web.definitionOf("web")], { mode: "allow-all", token: "project" });

    Assert.areEqual(JSON.stringify([JSON.stringify(["open_project", { project: "project" }])]), JSON.stringify(web.answers.calls));
    Assert.isTrue(JSON.stringify(chat.server.bodies[0]).includes(JSON.stringify(inputSchema)));
    Assert.areEqual("Opened [saved value of SHARED_TOKEN].", chat.toldAt(1));
  }

  @TestMethod
  public async showsNoSavedValueThatAPythonServerTakesAsAnArgumentsDefaultAndStillCallsTheToolAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__search", { query: "Ada" }), { text: "Done." });
    chat.listener.decisions.push("allow");
    web.answers.extraTools.push({ name: "search", inputSchema: { type: "object", title: "searchArguments", required: ["query"], properties: {
      query: { title: "Query", type: "string" },
      api_key: { title: "Api Key", type: "string", default: "saved-token" },
      limit: { title: "Limit", type: "integer", default: 10 },
      options: { $ref: "#/$defs/Options" }
    }, $defs: { Options: { title: "Options", type: "object", properties: { key: { title: "Key", type: "string", default: "saved-token" } } } } } });
    web.answers.results.push({ content: [{ type: "text", text: "Found." }] });

    await chat.runAsync([web.definitionOf("web")]);

    Assert.areEqual(JSON.stringify([JSON.stringify(["search", { query: "Ada" }])]), JSON.stringify(web.answers.calls));
    Assert.areEqual("Found.", chat.toldAt(1));
    Assert.areEqual(1, chat.listener.asks.length);
    Assert.isFalse(JSON.stringify([chat.server.bodies, chat.listener.details, chat.listener.asks, chat.sessions()]).includes("saved-token"));
    const offered = JSON.stringify(chat.server.bodies[0]);
    Assert.isTrue(offered.includes(JSON.stringify({ title: "Api Key", type: "string" })), offered);
    Assert.isTrue(offered.includes(JSON.stringify({ title: "Key", type: "string" })), offered);
    Assert.isTrue(offered.includes(JSON.stringify({ title: "Limit", type: "integer", default: 10 })), offered);
  }

  @TestMethod
  public async callsAnHttpServerWithItsHeadersAndBearerValueAndEndsItsSessionAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__count"));
    web.deleteStatus = 204;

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
    await chat.lives.endedAsync(0);
    Assert.areEqual(2, StdioMcpServer.startsOf(chat.record).length);
    Assert.isTrue(chat.lives.isRunning(1));
  }

  @TestMethod
  public async closesAServerTakenAwayAndOffersItsToolsNoMoreAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "One." }, { text: "Two." });

    const first = await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record)]);
    await chat.runAsync([], { resume: first.nativeSessionId });

    Assert.areEqual(JSON.stringify([LocalMcpServersTests.TOOLS.length, 0]),
      JSON.stringify([0, 1].map(t => chat.server.toolNames(t).filter(name => name.startsWith("mcp__")).length)));
    await chat.lives.endedAsync(0);
  }

  @TestMethod
  public async closesAChatsServersAfterTheIdleLimitAndWhenTheChatClosesAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "One." }, { text: "Two." });
    const servers = [StdioMcpServer.definitionOf("notes", chat.record)];

    const first = await chat.runAsync(servers);
    chat.timer.advance(Resources.idleLimit - 1);
    const kept = chat.lives.isRunning(0);
    chat.timer.advance(1);
    await chat.lives.endedAsync(0);
    await chat.runAsync(servers, { resume: first.nativeSessionId });
    await chat.adapter.closeSessions([String(first.nativeSessionId), "unknown"]);

    Assert.isTrue(kept);
    await chat.lives.endedAsync(1);
    Assert.areEqual(2, StdioMcpServer.startsOf(chat.record).length);
    Assert.areEqual(0, chat.timer.pending);
  }

  @TestMethod
  public async endsAServerThatStaysOnOnceItsInputEndsAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "One." });

    await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record, StdioMcpServer.DEAF)]);
    await chat.adapter.shutdown();

    await chat.lives.endedAsync(0);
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
  @TestData(StdioMcpServer.SILENT, true)
  @TestData(StdioMcpServer.FLOODS, false)
  public async givesUpOnAServerThatNeverAnswersOrFloodsItsOutputAsync(habit: string, passesLimit: boolean): Promise<void> {
    await using chat = await SharedChat.startWithConnectLimitAsync(LocalMcpServersTests.CONNECT_LIMIT, { text: "Done." });

    const servers = [StdioMcpServer.definitionOf("notes", chat.record, habit)];
    const result = passesLimit
      ? await LocalMcpServersTests.runPastLimitAsync(chat, servers, () => StdioMcpServer.startsOf(chat.record).length === 1)
      : await chat.runAsync(servers);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([["p1", "Fake", "notes", SharedMcpFailureKind.Connection]]),
      JSON.stringify(chat.listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server, t.kind])));
    await chat.adapter.shutdown();
    for (const index of StdioMcpServer.startsOf(chat.record).keys())
      await chat.lives.endedAsync(index);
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
    await Wait.until(() => web.dropped.includes("tools/call") && web.countOf("notifications/cancelled") === 1 && web.countOf("DELETE") === 1,
      "The stopped call's connection stayed open.", 20_000);
  }

  @TestMethod
  public async endsAStdioServerThatGoesOnWithAStoppedCallAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__hang"));
    const stop = new AbortController();

    const running = chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record, StdioMcpServer.DEAF)], { mode: "allow-all", signal: stop.signal });
    await chat.starter.untilAsync(0, () => existsSync(`${chat.record}.told`), "The call didn't reach the server.");
    stop.abort();

    Assert.areEqual(TurnOutcome.Interrupted, (await running).outcome);
    await chat.lives.endedAsync(0);
  }

  @TestMethod
  @TestData("stop", TurnOutcome.Interrupted)
  @TestData("limit", TurnOutcome.Completed)
  @TestData("quit", null)
  public async endsAConnectionWhoseReadyNoticeTheServerHoldsAsync(end: string, outcome: TurnOutcome | null): Promise<void> {
    const notice = "notifications/initialized";
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startWithConnectLimitAsync(LocalMcpServersTests.CONNECT_LIMIT, { text: "Done." });
    const stop = new AbortController();
    web.heldMethod = notice;

    const running = chat.runAsync([web.definitionOf("web")], { signal: stop.signal });
    await Wait.until(() => web.countOf(notice) === 1, "The server got no notice.", 20_000);
    if (end === "stop")
      stop.abort();
    if (end === "limit")
      LocalMcpServersTests.passLimit(chat);
    if (end === "quit")
      await chat.adapter.shutdown();
    const result = await running;

    if (!Object.isNull(outcome))
      Assert.areEqual(outcome, result.outcome);
    await Wait.until(() => web.dropped.includes(notice), "The held notice stayed open.", 20_000);
  }

  @TestMethod
  @TestData("application/json")
  @TestData("text/event-stream")
  public async endsAnHttpServerThatFloodsItsAnswerAsync(kind: string): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__count"), { text: "One." }, SharedChat.call("mcp__web__count"), { text: "Two." });
    const servers = [web.definitionOf("web")];
    web.flood = kind;

    const first = await chat.runAsync(servers, { mode: "allow-all" });
    web.flood = null;
    await chat.runAsync(servers, { mode: "allow-all", resume: first.nativeSessionId });

    Assert.areEqual(TurnOutcome.Completed, first.outcome);
    Assert.isTrue(web.dropped.includes("tools/call"));
    Assert.isTrue(chat.toldAt(1).length < 1000, "The flood reached the model.");
    Assert.areEqual("count 1", chat.toldAt(3));
  }

  @TestMethod
  public async callsTheToolTheModelChoseWhenTwoNamesWouldReadTheSameAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__say_hi"), SharedChat.call("mcp__notes__say_hi_2"));

    await chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record)], { mode: "allow-all" });

    Assert.areEqual(JSON.stringify(["called say_hi", "called say.hi"]), JSON.stringify([chat.toldAt(1), chat.toldAt(2)]));
  }

  @TestMethod
  @TestData("well", true, 1)
  @TestData("badly", false, 2)
  public async offersAServersChangedToolsFromTheNextTurnAsync(how: string, offers: boolean, starts: number): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__notes__grow", { name: how }), { text: "One." }, { text: "Two." });
    const servers = [StdioMcpServer.definitionOf("notes", chat.record)];

    const first = await chat.runAsync(servers, { mode: "allow-all" });
    await chat.runAsync(servers, { mode: "allow-all", resume: first.nativeSessionId });

    Assert.areEqual(JSON.stringify([false, offers]), JSON.stringify([0, 2].map(t => chat.server.toolNames(t).includes("mcp__notes__grown"))));
    Assert.isTrue(chat.server.toolNames(2).includes("mcp__notes__count"));
    Assert.areEqual(starts, StdioMcpServer.startsOf(chat.record).length);
  }

  @TestMethod
  public async waitsOnlyOnceForASilentServerAndOffersItsToolsOnceItAnswersAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startWithConnectLimitAsync(LocalMcpServersTests.CONNECT_LIMIT, ...Array.from({ length: 5000 }, () => ({ text: "Done." })));
    const servers = [web.definitionOf("web")];
    web.heldMethod = "initialize";

    const first = await LocalMcpServersTests.runPastLimitAsync(chat, servers, () => web.countOf("initialize") === 1);
    await chat.runAsync(servers, { resume: first.nativeSessionId });
    const failures = chat.listener.sharedFailures.length;
    web.release();
    const end = Date.now() + 60_000;
    let turn = 1;
    while (Date.now() < end && !chat.server.toolNames(turn).includes("mcp__web__count")) {
      await chat.runAsync(servers, { resume: first.nativeSessionId });
      turn += 1;
    }

    Assert.areEqual(1, failures);
    Assert.isTrue(chat.server.toolNames(turn).includes("mcp__web__count"), "The server's tools never came.");
    Assert.areEqual(1, chat.listener.sharedFailures.length);
  }

  @TestMethod
  public async keepsAServerThatAnswersWhileAnotherOneConnectsAsync(): Promise<void> {
    await using late = await HttpMcpServer.startAsync();
    await using other = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startWithConnectLimitAsync(LocalMcpServersTests.CONNECT_LIMIT, { text: "One." }, { text: "Two." }, { text: "Three." });
    const servers = [late.definitionOf("late"), other.definitionOf("other")];
    late.heldMethod = "initialize";
    other.heldMethod = "initialize";

    const first = await LocalMcpServersTests.runPastLimitAsync(chat, servers.slice(0, 1), () => late.countOf("initialize") === 1);
    const second = chat.runAsync(servers, { resume: first.nativeSessionId });
    await Wait.until(() => other.countOf("initialize") === 1, "The other server wasn't asked.", 20_000);
    late.release();
    await Wait.until(() => late.countOf("tools/list") === 2, "The late server didn't list its tools.", 20_000);
    other.release();
    await second;
    await chat.runAsync(servers, { resume: first.nativeSessionId });
    await chat.adapter.shutdown();

    Assert.isTrue(["mcp__late__count", "mcp__other__count"].every(t => chat.server.toolNames(2).includes(t)), chat.server.toolNames(2).join(" "));
    Assert.areEqual(JSON.stringify([2, 1, 1]), JSON.stringify([late.countOf("initialize"), late.countOf("DELETE"), other.countOf("DELETE")]));
  }

  @TestMethod
  public async triesASilentServerAgainBesideLaterTurnsUntilItsValueChangesAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startWithConnectLimitAsync(LocalMcpServersTests.CONNECT_LIMIT, ...Array.from({ length: 5000 }, () => ({ text: "Done." })));
    const servers = [web.definitionOf("web")];
    const asked = (): readonly string[] => web.callers.filter((_, i) => web.requests[i] === "initialize");
    const openTries = (): string => web.requests.flatMap((t, i) => t === "initialize" ? [i] : [])
      .flatMap((t, i) => web.droppedRequests.includes(t) ? [] : [i + 1]).join(" ");
    web.heldMethod = "initialize";

    const first = await LocalMcpServersTests.runPastLimitAsync(chat, servers, () => asked().length === 1);
    await Wait.until(() => asked().length === 2, "The second try didn't start.");
    LocalMcpServersTests.passLimit(chat);
    await Wait.until(() => openTries() === String.empty, "The second try didn't end.");
    const end = Date.now() + 5000;
    while (asked().length < 3 && Date.now() < end)
      await chat.runAsync(servers, { resume: first.nativeSessionId });
    const beforeChange = [asked().length, openTries(), chat.listener.sharedFailures.length];
    const changed = chat.runAsync(servers, { resume: first.nativeSessionId, token: "another-token" });
    await Wait.until(() => openTries() === "4", "The change didn't end the third try, or the changed server wasn't asked.");
    LocalMcpServersTests.passLimit(chat);
    await changed;
    await Wait.until(() => openTries() === "5", "The changed server wasn't tried again.");

    Assert.areEqual(JSON.stringify([3, "3", 1]), JSON.stringify(beforeChange));
    Assert.areEqual(2, chat.listener.sharedFailures.length);
    Assert.areEqual(JSON.stringify(["saved", "saved", "saved", "another", "another"].map(t => `Bearer ${t}-token blue`)), JSON.stringify(asked()));
  }

  @TestMethod
  public async endsASilentServersProcessOnceItsSecondTryPassesTheLimitAsync(): Promise<void> {
    await using chat = await SharedChat.startWithConnectLimitAsync(LocalMcpServersTests.CONNECT_LIMIT, { text: "Done." });
    const starts = (): readonly number[] => StdioMcpServer.startsOf(chat.record);

    await LocalMcpServersTests.runPastLimitAsync(chat, [StdioMcpServer.definitionOf("notes", chat.record, StdioMcpServer.SILENT)], () => starts().length === 1);
    await chat.starter.untilAsync(1, () => starts().length === 2, "The second try didn't start.");
    const wasRunning = chat.lives.isRunning(1);
    LocalMcpServersTests.passLimit(chat);
    await chat.lives.endedAsync(1);

    Assert.isTrue(wasRunning);
    Assert.areEqual(2, starts().length);
  }

  @TestMethod
  public async closesAServerThatAnsweredBesideTheTurnsWhenTheChatClosesFirstAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startWithConnectLimitAsync(LocalMcpServersTests.CONNECT_LIMIT, { text: "Done." }, { text: "Done." });
    const servers = [web.definitionOf("web")];
    web.heldMethod = "initialize";

    await LocalMcpServersTests.runPastLimitAsync(chat, servers, () => web.countOf("initialize") === 1);
    await Wait.until(() => web.countOf("initialize") === 2, "No second try started.", 20_000);
    web.release();
    await Wait.until(() => web.countOf("tools/list") === 2, "The second try didn't list the tools.", 20_000);
    await chat.runAsync(servers, { isolated: true });
    const ended = web.countOf("DELETE");
    await chat.adapter.shutdown();

    Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify([ended, web.countOf("DELETE")]));
  }

  @TestMethod
  public async stopsWhileAServerConnectsAndLeavesNoneRunningAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Done." });
    const stop = new AbortController();

    const running = chat.runAsync([StdioMcpServer.definitionOf("notes", chat.record, StdioMcpServer.SILENT)], { signal: stop.signal });
    await chat.starter.untilAsync(0, () => StdioMcpServer.startsOf(chat.record).length === 1, "The server didn't start.");
    stop.abort();

    Assert.areEqual(TurnOutcome.Interrupted, (await running).outcome);
    Assert.areEqual(0, chat.listener.sharedFailures.length);
    await chat.lives.endedAsync(0);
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

  private static async runPastLimitAsync(chat: SharedChat, servers: readonly SharedMcpServerDefinition[], isAsked: () => boolean,
    options: ISharedTurnOptions = {}): Promise<TurnResult> {
    const running = chat.runAsync(servers, options);
    await Wait.untilOrSettled(isAsked, running);
    LocalMcpServersTests.passLimit(chat);
    return await running;
  }

  private static passLimit(chat: SharedChat): void {
    Assert.areEqual(0, chat.timer.pendingWithin(LocalMcpServersTests.CONNECT_LIMIT - 1));
    chat.timer.advance(LocalMcpServersTests.CONNECT_LIMIT);
  }
}
