/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { chmodSync, closeSync, existsSync, mkdirSync, openSync, truncateSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { ForkRequest, SessionCompaction, SharedMcpValues, TurnOutcome, TurnRequest, type TurnResult, TurnTools } from "@noldova/teamrun.core";
import { ApprovalKind, AuthStatus, DetailKind, type IMcpToolHost, MessageAttachment, Provider, type ProviderModel, RequestedSettings }
  from "@noldova/teamrun.protocol";
import { LocalAdapter } from "@noldova/teamrun.providers";

import { LocalChatServer } from "../../fixtures/local-chat-server.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import type { ILocalChatServerAnswer } from "../../interfaces/i-local-chat-server-answer.js";
import type { ILocalTurnOptions } from "../../interfaces/i-local-turn-options.js";

@TestClass
export class LocalAdapterTests {
  private static readonly MADE: string = "made.txt";
  private static readonly MAKE: string = `echo made > ${LocalAdapterTests.MADE}`;

  @TestMethod
  public async asksBeforeACommandWhenNoModeIsRequestedAndRunsItOnceAllowedAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "run_command", arguments: { command: LocalAdapterTests.MAKE } }] });
    turn.listener.decisions.push("allow");

    const outcome = (await turn.runAsync({ mode: null })).outcome;

    Assert.areEqual(TurnOutcome.Completed, outcome);
    Assert.areEqual(JSON.stringify([[ApprovalKind.Command, "run_command"]]), JSON.stringify(turn.listener.asks.map(t => [t.kind, t.nativeKind])));
    Assert.areEqual(JSON.stringify(["allow", "deny"]), JSON.stringify(turn.listener.asks[0]?.options.map(t => t.id)));
    Assert.isTrue(existsSync(turn.directory.resolve(LocalAdapterTests.MADE)));
  }

  @TestMethod
  public async runsNoCommandThePersonDeniedAndTellsTheModelSoAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "run_command", arguments: { command: LocalAdapterTests.MAKE } }] });
    turn.listener.decisions.push("deny");

    await turn.runAsync({});

    Assert.areEqual(1, turn.listener.asks.length);
    Assert.isFalse(existsSync(turn.directory.resolve(LocalAdapterTests.MADE)));
    Assert.areEqual("The person denied this.", turn.server.messages(1).at(-1)?.["content"]);
  }

  @TestMethod
  public async asksBeforeAFileChangeButNotBeforeReadingAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({
      calls: [{ name: "read_file", arguments: { path: "seen.txt" } }, { name: "write_file", arguments: { path: LocalAdapterTests.MADE, content: "made" } }]
    });
    writeFileSync(turn.directory.resolve("seen.txt"), "seen");
    turn.listener.decisions.push("allow");

    await turn.runAsync({});

    Assert.areEqual(JSON.stringify([[ApprovalKind.FileChange, "write_file"]]), JSON.stringify(turn.listener.asks.map(t => [t.kind, t.nativeKind])));
    Assert.isTrue(existsSync(turn.directory.resolve(LocalAdapterTests.MADE)));
  }

  @TestMethod
  public async runsCommandsWithoutAskingInAllowAllAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "run_command", arguments: { command: LocalAdapterTests.MAKE } }] });

    await turn.runAsync({ mode: "allow-all" });

    Assert.areEqual(0, turn.listener.asks.length);
    Assert.isTrue(existsSync(turn.directory.resolve(LocalAdapterTests.MADE)));
  }

  @TestMethod
  public async offersOnlyReadingToolsInReadOnlyAndRunsNoCommandItWasNotOfferedAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "run_command", arguments: { command: LocalAdapterTests.MAKE } }] });

    await turn.runAsync({ mode: "read-only" });

    Assert.areEqual(JSON.stringify(["list_files", "read_file"]), JSON.stringify(turn.server.toolNames(0)));
    Assert.areEqual(0, turn.listener.asks.length);
    Assert.isFalse(existsSync(turn.directory.resolve(LocalAdapterTests.MADE)));
    Assert.areEqual("There's no tool run_command.", turn.server.messages(1).at(-1)?.["content"]);
  }

  @TestMethod
  public async writesTheToolsIntoThePromptAndReadsCallsFromTheTextWhenTheServerCannotParseThemAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ error: "Failed to parse tool call" },
      { text: "Reading.<tool_call>\n{\"name\": \"read_file\", \"arguments\": {\"path\": \"seen.txt\"}}\n</tool_call>" }, { text: "It says seen." });
    writeFileSync(turn.directory.resolve("seen.txt"), "seen");

    const outcome = (await turn.runAsync({})).outcome;

    Assert.areEqual(TurnOutcome.Completed, outcome);
    Assert.areEqual(JSON.stringify([5, 0, 0]), JSON.stringify([0, 1, 2].map(t => turn.server.toolNames(t).length)));
    Assert.isTrue(String(turn.server.messages(1)[0]?.["content"]).startsWith("# Tools"));
    Assert.isTrue(String(turn.server.messages(2).at(-1)?.["content"]).endsWith("1\tseen"));
    const texts = turn.listener.details.filter(t => t.kind === DetailKind.Text).map(t => t.text);
    Assert.areEqual(JSON.stringify(["Reading.", "It says seen."]), JSON.stringify(texts));
    Assert.areEqual(0, turn.listener.asks.length);
  }

  @TestMethod
  public async carriesTheConversationIntoTheTurnThatResumesItsSessionAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "First answer." }, { text: "Second answer." });

    const first = await turn.runAsync({ prompt: "First question." });
    const second = await turn.runAsync({ prompt: "Second question.", resume: first.nativeSessionId });

    Assert.areEqual(first.nativeSessionId, second.nativeSessionId);
    Assert.areEqual(JSON.stringify(["user First question.", "assistant First answer.", "user Second question."]),
      JSON.stringify(turn.server.messages(1).map(t => `${String(t["role"])} ${String(t["content"])}`)));
  }

  @TestMethod
  public async compactsASessionInPlaceKeepingTheLatestWholeTurnsWithinTheBudgetAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "First answer." }, { text: "Second answer." }, { text: "Third answer." },
      { text: "Fourth answer." });
    const first = await turn.runAsync({ prompt: "First question." });
    const session = String(first.nativeSessionId);
    await turn.runAsync({ prompt: "Second question.", resume: session });
    await turn.runAsync({ prompt: "Third question.", resume: session });

    await turn.adapter.compactSessionAsync(new SessionCompaction(turn.provider, session, turn.directory.path, "Earlier work, in short.", 30),
      new AbortController().signal);
    const fourth = await turn.runAsync({ prompt: "Fourth question.", resume: session });

    Assert.areEqual(session, fourth.nativeSessionId);
    Assert.areEqual(JSON.stringify(["user Earlier work, in short.", "user Third question.", "assistant Third answer.", "user Fourth question."]),
      JSON.stringify(turn.server.messages(3).map(t => `${String(t["role"])} ${String(t["content"])}`)));
  }

  @TestMethod
  public async compactsASessionOnlyAfterTheTurnRunningOnItEndsAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "First answer." }, { text: "Second answer." }, { text: "Third answer." });
    const first = await turn.runAsync({ prompt: "First question." });
    const session = String(first.nativeSessionId);

    const second = turn.runAsync({ prompt: "Second question.", resume: session });
    await turn.adapter.compactSessionAsync(new SessionCompaction(turn.provider, session, turn.directory.path, "Earlier work, in short.", 0),
      new AbortController().signal);
    await second;
    await turn.runAsync({ prompt: "Third question.", resume: session });

    Assert.areEqual(JSON.stringify(["user Earlier work, in short.", "user Third question."]),
      JSON.stringify(turn.server.messages(2).map(t => `${String(t["role"])} ${String(t["content"])}`)));
  }

  @TestMethod
  public async refusesToCompactASessionItDoesNotHaveAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync();

    await Assert.throwsAsync(() => turn.adapter.compactSessionAsync(new SessionCompaction(turn.provider, "no-such-session", turn.directory.path,
      "Earlier work, in short.", 0), new AbortController().signal), Error);
  }

  @TestMethod
  public async asksBeforeATeamRunToolThatChangesThingsButNotBeforeAReadOnlyOrApprovedOneAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({
      calls: [{ name: "teamrun_read", arguments: {} }, { name: "teamrun_send", arguments: { text: "hi" } }, { name: "teamrun_rename", arguments: {} }]
    });
    const host = new LocalToolHost();
    turn.listener.decisions.push("allow");

    await turn.runAsync({ tools: new TurnTools(host, ["teamrun_rename"]) });

    Assert.areEqual(JSON.stringify([[ApprovalKind.Tool, "teamrun_send"]]), JSON.stringify(turn.listener.asks.map(t => [t.kind, t.nativeKind])));
    Assert.areEqual("teamrun_read,teamrun_send,teamrun_rename", host.calls.join(","));
    Assert.areEqual("teamrun_send ran", turn.server.messages(1).find(t => t["tool_call_id"] === "call-1-1")?.["content"]);
  }

  @TestMethod
  public async answersAnIsolatedTurnInOneCompletionWithoutToolsOrASavedSessionAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "A summary." });
    const host = new LocalToolHost();

    const result = await turn.runAsync({ isolated: true, tools: new TurnTools(host, []) });

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(1, turn.server.bodies.length);
    Assert.areEqual(0, turn.server.toolNames(0).length);
    Assert.isFalse(existsSync(join(turn.models.path, "local-sessions", `${String(result.nativeSessionId)}.json`)));
  }

  @TestMethod
  public async offersOnlyTheReadOnlyTeamRunToolsInReadOnlyAndCallsNoOtherAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "teamrun_send", arguments: { text: "hi" } }] });
    const host = new LocalToolHost();

    await turn.runAsync({ mode: "read-only", tools: new TurnTools(host, []) });

    Assert.areEqual(JSON.stringify(["list_files", "read_file", "teamrun_read"]), JSON.stringify(turn.server.toolNames(0)));
    Assert.areEqual(0, host.calls.length);
    Assert.areEqual("There's no tool teamrun_send.", turn.server.messages(1).at(-1)?.["content"]);
  }

  @TestMethod
  public async sendsAnImageToAModelThatSeesImagesAndNamesTheFilesItLeftOutAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "A dot." });
    turn.seeImages();
    const attachments = LocalAdapterTests.attach(turn);

    await turn.runAsync({ prompt: "Look.", attachments });

    Assert.areEqual(JSON.stringify([{ type: "text", text: "Look." }, { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw==" } }]),
      JSON.stringify(turn.server.messages(0).at(-1)?.["content"]));
    Assert.areEqual("1 attachment(s) weren't sent: this model reads text only, or the files aren't images.",
      turn.listener.details.find(t => t.kind === DetailKind.Note)?.text);
  }

  @TestMethod
  public async sendsNoImageToAModelThatReadsTextOnlyAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "Can't see." });

    await turn.runAsync({ prompt: "Look.", attachments: LocalAdapterTests.attach(turn) });

    Assert.areEqual("Look.", turn.server.messages(0).at(-1)?.["content"]);
    Assert.areEqual("2 attachment(s) weren't sent: this model reads text only, or the files aren't images.",
      turn.listener.details.find(t => t.kind === DetailKind.Note)?.text);
  }

  @TestMethod
  public async stopsAReplyThatKeepsCallingToolsAfterItsStepsAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync(...Array.from({ length: 30 }, () => ({ calls: [{ name: "list_files", arguments: { path: "." } }] })));

    const outcome = (await turn.runAsync({})).outcome;

    Assert.areEqual(TurnOutcome.Completed, outcome);
    Assert.areEqual(24, turn.server.bodies.length);
    Assert.areEqual("Stopped after 24 tool steps in one reply.", turn.listener.details.at(-1)?.text);
  }

  @TestMethod
  public async listsTheDownloadedModelsWithTheirPartsAndProjectorsAndThenTheServersModelsAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync();
    const folder = turn.models.resolve("models");
    mkdirSync(folder);
    for (const [file, size] of [["Qwen3-4B-Q4_K_M.gguf", 2e8], ["mmproj-Qwen3-4B-F16.gguf", 1], ["Big-Q4_0-00001-of-00002.gguf", 3e8],
      ["Big-Q4_0-00002-of-00002.gguf", 2e8], ["notes.txt", 1]] as const) {
      writeFileSync(join(folder, file), Buffer.alloc(0));
      truncateSync(join(folder, file), size);
    }

    const list = await turn.adapter.listModels(turn.managedProvider);

    Assert.areEqual(JSON.stringify([
      ["this-pc/Big-Q4_0", "Big Q4 0", "On this PC · 0.5 GB · started by TeamRun", false, true],
      ["this-pc/Qwen3-4B-Q4_K_M", "Qwen3 4B Q4 K M", "On this PC · 0.2 GB · started by TeamRun", true, false]]),
      JSON.stringify(list.models.map(t => [t.id, t.displayName, t.description, t.supportsImages, t.isDefault])));
    Assert.areEqual("ask", list.defaultMode);
    Assert.areEqual(JSON.stringify(list.models.map(t => t.id)), JSON.stringify((await turn.adapter.listModels(null)).models.map(t => t.id)));
  }

  @TestMethod
  public async offersAModelFileTheContextLengthItsHeaderNamesAndAnyLengthForAFileWithoutOneAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync();
    const folder = turn.models.resolve("models");
    mkdirSync(folder);
    writeFileSync(join(folder, "Tiny-Q4_0.gguf"), LocalAdapterTests.gguf("qwen3", 40960));
    writeFileSync(join(folder, "Old-Q4_0.gguf"), "not a GGUF file");

    const list = await turn.adapter.listModels(turn.managedProvider);

    Assert.areEqual(JSON.stringify([
      ["this-pc/Old-Q4_0", { presets: [], minimum: 2048, maximum: 10000000, reported: false }],
      ["this-pc/Tiny-Q4_0", { presets: [8192, 16384, 32768, 40960], minimum: 2048, maximum: 40960, reported: true }]]),
      JSON.stringify(list.models.map(t => [t.id, LocalAdapterTests.windowsOf(t)])));
  }

  @TestMethod
  public async listsAServersModelsWithTheContextAndImagesTheServerReportsAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync();
    const listed: unknown[] = [];

    listed.push(await LocalAdapterTests.describeAsync(turn));
    turn.server.tell("GET", "/api/v0/models/fake-model", { type: "vlm", state: "loaded", loaded_context_length: 8192 });
    listed.push(await LocalAdapterTests.describeAsync(turn));
    turn.server.tell("GET", "/api/v0/models/fake-model", { type: "llm", state: "not-loaded", max_context_length: 131072 });
    listed.push(await LocalAdapterTests.describeAsync(turn));
    turn.server.facts.clear();
    turn.server.tell("POST", "/api/show", { capabilities: ["completion", "vision"], parameters: "temperature 0.7\nnum_ctx 16384" })
      .tell("GET", "/api/ps", { models: [{ name: LocalChatServer.MODEL, context_length: 24576 }] });
    listed.push(await LocalAdapterTests.describeAsync(turn));
    turn.server.tell("GET", "/api/ps", { models: [] });
    listed.push(await LocalAdapterTests.describeAsync(turn));
    turn.server.facts.clear();
    turn.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 32768 }, modalities: { vision: false } });
    listed.push(await LocalAdapterTests.describeAsync(turn));

    const unknown = { presets: [], minimum: 2048, maximum: 10000000, reported: false };
    Assert.areEqual(JSON.stringify([
      [`On ${turn.server.address}`, false, unknown],
      [`On ${turn.server.address}`, true, { presets: [8192], minimum: 8192, maximum: 8192, reported: true }],
      [`On ${turn.server.address}`, false, unknown],
      [`On ${turn.server.address}`, true, { presets: [24576], minimum: 24576, maximum: 24576, reported: true }],
      [`On ${turn.server.address}`, true, { presets: [16384], minimum: 16384, maximum: 16384, reported: true }],
      [`On ${turn.server.address}`, false, { presets: [32768], minimum: 32768, maximum: 32768, reported: true }]]), JSON.stringify(listed));
  }

  @TestMethod
  public async checksThatItsServerAnswersAndFailsATurnPlainlyWhenItDoesntAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync();
    const gone = await LocalChatServer.start();
    const address = gone.address;
    await gone[Symbol.asyncDispose]();
    const down = turn.providerAt(address);
    const reason = `The model server at ${address} isn't answering. Start it, or check the provider's server address in Providers.`;

    const answering = await turn.adapter.checkSignIn(turn.provider);
    const managed = await turn.adapter.checkSignIn(turn.managedProvider);
    const silent = await turn.adapter.checkSignIn(down);
    const list = await turn.adapter.listModels(down);
    const result = await turn.runAsync({ address });

    Assert.areEqual(JSON.stringify([AuthStatus.LoggedIn, null]), JSON.stringify([answering.authStatus, answering.error]));
    Assert.areEqual(AuthStatus.LoggedIn, managed.authStatus);
    Assert.areEqual(JSON.stringify([AuthStatus.Error, reason]), JSON.stringify([silent.authStatus, silent.error]));
    Assert.areEqual(JSON.stringify([0, true]), JSON.stringify([list.models.length, list.partial]));
    Assert.areEqual(`${TurnOutcome.Failed} ${reason}`, `${result.outcome} ${String(result.error)}`);
    Assert.areEqual(0, turn.server.bodies.length);
  }

  @TestMethod
  public async reportsWhatTheTurnUsedWithTheWindowTheServerRunsOrThePersonChoseAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "list_files", arguments: { path: "." } }] }, { text: "Done." }, { text: "Again." },
      { text: "Unknown." });
    turn.seeImages();

    await turn.runAsync({ mode: "allow-all" });
    const served = turn.listener.usages.map(t => t.toJson());
    await turn.runAsync({ contextWindow: 20000 });
    const chosen = LocalAdapterTests.lastUsage(turn);
    turn.server.facts.clear();
    await turn.runAsync({});
    const unknown = LocalAdapterTests.lastUsage(turn);

    Assert.areEqual(JSON.stringify([[10, 5, 15, 32768], [20, 10, 15, 32768]]),
      JSON.stringify(served.map(t => [t["inputTokens"], t["outputTokens"], LocalAdapterTests.contextOf(t, "usedTokens"),
        LocalAdapterTests.contextOf(t, "windowTokens")])));
    Assert.areEqual(20000, LocalAdapterTests.contextOf(chosen, "windowTokens"));
    Assert.isNull(unknown["context"]);
  }

  @TestMethod
  public async keepsTheChatsLinesOfTheInstructionsWithThePromptAndTheRestAsTheSystemMessageAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "Brief." });
    const chat = "Chat 01a25cd2-e18d-7709-930a-3dc55fe3bd45 is yours.";

    await turn.runAsync({ instructions: `Be brief.\n\n${chat}\nWork in ${turn.directory.path}.\n\n\nKeep going.` });

    Assert.areEqual(JSON.stringify([
      { role: "system", content: "Be brief.\n\nKeep going." },
      { role: "user", content: `<chat-context>\n${chat}\nWork in ${turn.directory.path}.\n</chat-context>\n\nGo.` }]), JSON.stringify(turn.server.messages(0)));
  }

  @TestMethod
  public async asksForThinkingWhenItIsOnAndShowsTheModelsReasoningAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ reasoning: "Thinking it over.", text: "Answer." });

    await turn.runAsync({ effort: "on" });

    Assert.areEqual(JSON.stringify({ enable_thinking: true }), JSON.stringify(turn.server.bodies[0]?.["chat_template_kwargs"]));
    Assert.areEqual(JSON.stringify(["Thinking it over.", "Answer."]),
      JSON.stringify(turn.listener.details.filter(t => t.kind === DetailKind.Reasoning || t.kind === DetailKind.Text).map(t => t.text)));
    Assert.isTrue(turn.listener.thinking > 0);
  }

  @TestMethod
  public async carriesTheConversationIntoAForkOfItsSessionAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "First answer." }, { text: "Forked answer." });

    const first = await turn.runAsync({ prompt: "First question." });
    const fork = await turn.adapter.forkSession(new ForkRequest(null, turn.directory.path, first.nativeSessionId ?? "", "last",
      new RequestedSettings("local", null, null)));
    await turn.runAsync({ prompt: "Forked question.", resume: fork.nativeSessionId });

    Assert.areNotEqual(first.nativeSessionId, fork.nativeSessionId);
    Assert.areEqual("user First question.,assistant First answer.,user Forked question.",
      turn.server.messages(1).map(t => `${String(t["role"])} ${String(t["content"])}`).join(","));
  }

  @TestMethod
  public async failsTheTurnOfADownloadedModelWhenLlamaServerIsMissingAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync();
    const server = LocalAdapterTests.download(turn);

    const result = await turn.runAsync({ managed: true });

    Assert.areEqual(`${TurnOutcome.Failed} llama-server isn't at ${server}.`, `${result.outcome} ${String(result.error)}`);
  }

  @TestMethod
  public async failsTheTurnOfADownloadedModelWhenItsLlamaServerIsAFolderAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync();
    const server = LocalAdapterTests.download(turn);
    mkdirSync(server, { recursive: true });

    const result = await turn.runAsync({ managed: true });

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.isTrue(String(result.error).startsWith(`llama-server couldn't start: spawn ${server} E`));
  }

  @TestMethod
  public async failsTheTurnOfADownloadedModelWhenItsLlamaServerCannotRunAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync();
    const server = LocalAdapterTests.download(turn);
    mkdirSync(dirname(server), { recursive: true });
    writeFileSync(server, "not a program");
    chmodSync(server, 0o755);
    const held = openSync(server, "r+");

    let result: TurnResult;
    try {
      result = await turn.runAsync({ managed: true });
    }
    finally {
      closeSync(held);
    }

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.isTrue(/^llama-server couldn't start: spawn [A-Z]+$/u.test(String(result.error)), String(result.error));
  }

  private static async describeAsync(turn: LocalTurn): Promise<unknown> {
    const [model] = (await turn.adapter.listModels(turn.provider)).models;
    return Object.isUndefined(model) ? null : [model.description, model.supportsImages, LocalAdapterTests.windowsOf(model)];
  }

  private static windowsOf(model: ProviderModel): JsonObject | null {
    return Object.isNull(model.contextWindows) ? null : model.contextWindows.toJson();
  }

  private static lastUsage(turn: LocalTurn): JsonObject {
    const usage = turn.listener.usages.at(-1);
    if (Object.isUndefined(usage))
      throw new Error("The turn reported no usage.");
    return usage.toJson();
  }

  private static contextOf(usage: JsonObject, field: string): number | null {
    const context = JsonReader.fromValue(usage).readNullableObject("context");
    return Object.isNull(context) ? null : context.readInteger(field);
  }

  private static gguf(architecture: string, contextLength: number): Buffer {
    const text = LocalAdapterTests.ggufText;
    const u32 = LocalAdapterTests.ggufUint32;
    const u64 = LocalAdapterTests.ggufUint64;
    return Buffer.concat([Buffer.from("GGUF", "latin1"), u32(3), u64(0), u64(5),
      text("general.name"), u32(8), text("Tiny"),
      text("general.architecture"), u32(8), text(architecture),
      text(`${architecture}.block_sizes`), u32(9), u32(4), u64(2), u32(1), u32(2),
      text("tokenizer.ggml.tokens"), u32(9), u32(8), u64(2), text("a"), text("b"),
      text(`${architecture}.context_length`), u32(4), u32(contextLength)]);
  }

  private static ggufText(value: string): Buffer {
    const bytes = Buffer.from(value, "utf8");
    return Buffer.concat([LocalAdapterTests.ggufUint64(bytes.length), bytes]);
  }

  private static ggufUint32(value: number): Buffer {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32LE(value);
    return bytes;
  }

  private static ggufUint64(value: number): Buffer {
    const bytes = Buffer.alloc(8);
    bytes.writeBigUInt64LE(BigInt(value));
    return bytes;
  }

  private static download(turn: LocalTurn): string {
    mkdirSync(turn.models.resolve("models"));
    writeFileSync(turn.models.resolve("models", "Tiny-Q4_0.gguf"), "model");
    return turn.models.resolve("llama-server", process.platform === "win32" ? "llama-server.exe" : "llama-server");
  }

  private static attach(turn: LocalTurn): readonly MessageAttachment[] {
    writeFileSync(turn.directory.resolve("dot.png"), Buffer.from("iVBORw==", "base64"));
    writeFileSync(turn.directory.resolve("notes.txt"), "notes");
    return [new MessageAttachment("dot.png", "image/png", 4, turn.directory.resolve("dot.png")),
      new MessageAttachment("notes.txt", "text/plain", 5, turn.directory.resolve("notes.txt"))];
  }
}

class LocalToolHost implements IMcpToolHost {
  public readonly calls: string[] = [];

  public listToolsAsync(_signal: AbortSignal): Promise<readonly JsonObject[]> {
    return Promise.resolve([
      { name: "teamrun_read", description: "Reads.", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
      { name: "teamrun_send", description: "Sends.", inputSchema: { type: "object" } },
      { name: "teamrun_rename", description: "Renames.", inputSchema: { type: "object" } }]);
  }

  public callToolAsync(name: string, _input: JsonObject, _signal: AbortSignal): Promise<JsonObject> {
    this.calls.push(name);
    return Promise.resolve({ content: [{ type: "text", text: `${name} ran` }], isError: false });
  }
}

class LocalTurn implements AsyncDisposable {
  public readonly directory: TemporaryDirectory = new TemporaryDirectory();
  public readonly models: TemporaryDirectory = new TemporaryDirectory();
  public readonly listener: RecordingTurnListener = new RecordingTurnListener();
  public readonly server: LocalChatServer;
  public readonly adapter: LocalAdapter;

  private constructor(server: LocalChatServer) {
    this.server = server;
    mkdirSync(this.models.path, { recursive: true });
    this.adapter = new LocalAdapter({ NOLDOVA_MODELS_DIR: this.models.path });
  }

  public get provider(): Provider {
    return this.providerAt(this.server.address);
  }

  public get managedProvider(): Provider {
    return this.providerAt(null);
  }

  public static async startAsync(...answers: readonly ILocalChatServerAnswer[]): Promise<LocalTurn> {
    return new LocalTurn((await LocalChatServer.start()).answer(...answers));
  }

  public seeImages(): void {
    this.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 32768 }, modalities: { vision: true } });
  }

  public runAsync(options: ILocalTurnOptions): Promise<TurnResult> {
    const requested = new RequestedSettings("local", null, options.effort ?? null, null, Object.isUndefined(options.mode) ? "ask" : options.mode, false,
      Object.isUndefined(options.contextWindow) ? null : options.contextWindow);
    const provider = options.managed === true ? this.managedProvider : Object.isUndefined(options.address) ? this.provider : this.providerAt(options.address);
    const request = new TurnRequest(provider, this.directory.path, options.prompt ?? "Go.", requested,
      options.resume ?? null, options.attachments ?? [],
      options.instructions ?? null, null, {}, false, options.tools ?? null, [], null, undefined, SharedMcpValues.none, null, options.isolated === true);
    return this.adapter.runTurn(request, this.listener, new AbortController().signal);
  }

  public providerAt(address: string | null): Provider {
    return new Provider("p1", "local", "Fake", this.models.path, AuthStatus.LoggedIn, null, null, null, null, "2026-12-10T00:00:00Z", true, false, null,
      address);
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.adapter.shutdown();
    await this.server[Symbol.asyncDispose]();
    this.directory[Symbol.dispose]();
    this.models[Symbol.dispose]();
  }
}
