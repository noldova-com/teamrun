/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import { TurnOutcome, TurnRequest, type TurnResult, TurnTools } from "@noldova/teamrun.core";
import { ApprovalKind, DetailKind, type IMcpToolHost, MessageAttachment, RequestedSettings } from "@noldova/teamrun.protocol";
import { LocalAdapter } from "@noldova/teamrun.providers";

import { LocalChatServer, type LocalChatServerAnswer } from "../../fixtures/local-chat-server.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class LocalAdapterTests {
  private static readonly MADE: string = "made.txt";
  private static readonly MAKE: string = `echo made > ${LocalAdapterTests.MADE}`;

  @TestMethod
  public async asksBeforeACommandWhenNoModeIsRequestedAndRunsItOnceAllowedAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "run_command", arguments: { command: LocalAdapterTests.MAKE } }] });
    turn.listener.decisions.push("allow");

    const outcome = (await turn.runAsync(null)).outcome;

    Assert.areEqual(TurnOutcome.Completed, outcome);
    Assert.areEqual(JSON.stringify([[ApprovalKind.Command, "run_command"]]), JSON.stringify(turn.listener.asks.map(t => [t.kind, t.nativeKind])));
    Assert.areEqual(JSON.stringify(["allow", "deny"]), JSON.stringify(turn.listener.asks[0]?.options.map(t => t.id)));
    Assert.isTrue(existsSync(turn.directory.resolve(LocalAdapterTests.MADE)));
  }

  @TestMethod
  public async runsNoCommandThePersonDeniedAndTellsTheModelSoAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "run_command", arguments: { command: LocalAdapterTests.MAKE } }] });
    turn.listener.decisions.push("deny");

    await turn.runAsync("ask");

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

    await turn.runAsync("ask");

    Assert.areEqual(JSON.stringify([[ApprovalKind.FileChange, "write_file"]]), JSON.stringify(turn.listener.asks.map(t => [t.kind, t.nativeKind])));
    Assert.isTrue(existsSync(turn.directory.resolve(LocalAdapterTests.MADE)));
  }

  @TestMethod
  public async runsCommandsWithoutAskingInAllowAllAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "run_command", arguments: { command: LocalAdapterTests.MAKE } }] });

    await turn.runAsync("allow-all");

    Assert.areEqual(0, turn.listener.asks.length);
    Assert.isTrue(existsSync(turn.directory.resolve(LocalAdapterTests.MADE)));
  }

  @TestMethod
  public async offersOnlyReadingToolsInReadOnlyAndRunsNoCommandItWasNotOfferedAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "run_command", arguments: { command: LocalAdapterTests.MAKE } }] });

    await turn.runAsync("read-only");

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

    const outcome = (await turn.runAsync("ask")).outcome;

    Assert.areEqual(TurnOutcome.Completed, outcome);
    Assert.areEqual(JSON.stringify([5, 0, 0]), JSON.stringify([0, 1, 2].map(t => turn.server.toolNames(t).length)));
    Assert.isTrue(String(turn.server.messages(1)[0]?.["content"]).startsWith("# Tools"));
    Assert.isTrue(String(turn.server.messages(2).at(-1)?.["content"]).endsWith("1\tseen"));
    Assert.areEqual(JSON.stringify(["Reading.", "It says seen."]), JSON.stringify(turn.listener.details.filter(t => t.kind === DetailKind.Text).map(t => t.text)));
    Assert.areEqual(0, turn.listener.asks.length);
  }

  @TestMethod
  public async carriesTheConversationIntoTheTurnThatResumesItsSessionAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "First answer." }, { text: "Second answer." });

    const first = await turn.runAsync("ask", "First question.");
    const second = await turn.runAsync("ask", "Second question.", first.nativeSessionId);

    Assert.areEqual(first.nativeSessionId, second.nativeSessionId);
    Assert.areEqual(JSON.stringify(["user First question.", "assistant First answer.", "user Second question."]),
      JSON.stringify(turn.server.messages(1).map(t => `${String(t["role"])} ${String(t["content"])}`)));
  }

  @TestMethod
  public async asksBeforeATeamRunToolThatChangesThingsButNotBeforeAReadOnlyOrApprovedOneAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({
      calls: [{ name: "teamrun_read", arguments: {} }, { name: "teamrun_send", arguments: { text: "hi" } }, { name: "teamrun_rename", arguments: {} }]
    });
    const host = new LocalToolHost();
    turn.listener.decisions.push("allow");

    await turn.runAsync("ask", "Go.", null, new TurnTools(host, ["teamrun_rename"]));

    Assert.areEqual(JSON.stringify([[ApprovalKind.Tool, "teamrun_send"]]), JSON.stringify(turn.listener.asks.map(t => [t.kind, t.nativeKind])));
    Assert.areEqual("teamrun_read,teamrun_send,teamrun_rename", host.calls.join(","));
    Assert.areEqual("teamrun_send ran", turn.server.messages(1).find(t => t["tool_call_id"] === "call-1-1")?.["content"]);
  }

  @TestMethod
  public async offersOnlyTheReadOnlyTeamRunToolsInReadOnlyAndCallsNoOtherAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ calls: [{ name: "teamrun_send", arguments: { text: "hi" } }] });
    const host = new LocalToolHost();

    await turn.runAsync("read-only", "Go.", null, new TurnTools(host, []));

    Assert.areEqual(JSON.stringify(["list_files", "read_file", "teamrun_read"]), JSON.stringify(turn.server.toolNames(0)));
    Assert.areEqual(0, host.calls.length);
    Assert.areEqual("There's no tool teamrun_send.", turn.server.messages(1).at(-1)?.["content"]);
  }

  @TestMethod
  public async sendsAnImageToAModelThatSeesImagesAndNamesTheFilesItLeftOutAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "A dot." });
    turn.seeImages();
    const attachments = LocalAdapterTests.attach(turn);

    await turn.runAsync("ask", "Look.", null, null, attachments);

    Assert.areEqual(JSON.stringify([{ type: "text", text: "Look." }, { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw==" } }]),
      JSON.stringify(turn.server.messages(0).at(-1)?.["content"]));
    Assert.areEqual("1 attachment(s) weren't sent: this model reads text only, or the files aren't images.",
      turn.listener.details.find(t => t.kind === DetailKind.Note)?.text);
  }

  @TestMethod
  public async sendsNoImageToAModelThatReadsTextOnlyAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync({ text: "Can't see." });

    await turn.runAsync("ask", "Look.", null, null, LocalAdapterTests.attach(turn));

    Assert.areEqual("Look.", turn.server.messages(0).at(-1)?.["content"]);
    Assert.areEqual("2 attachment(s) weren't sent: this model reads text only, or the files aren't images.",
      turn.listener.details.find(t => t.kind === DetailKind.Note)?.text);
  }

  @TestMethod
  public async stopsAReplyThatKeepsCallingToolsAfterItsStepsAsync(): Promise<void> {
    await using turn = await LocalTurn.startAsync(...Array.from({ length: 30 }, () => ({ calls: [{ name: "list_files", arguments: { path: "." } }] })));

    const outcome = (await turn.runAsync("ask")).outcome;

    Assert.areEqual(TurnOutcome.Completed, outcome);
    Assert.areEqual(24, turn.server.bodies.length);
    Assert.areEqual("Stopped after 24 tool steps in one reply.", turn.listener.details.at(-1)?.text);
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
  private readonly adapter: LocalAdapter;

  private constructor(server: LocalChatServer) {
    this.server = server;
    mkdirSync(this.models.path, { recursive: true });
    writeFileSync(this.models.resolve("sources.json"), JSON.stringify([{ name: "Fake", address: server.address }]));
    this.adapter = new LocalAdapter({ NOLDOVA_MODELS_DIR: this.models.path });
  }

  public static async startAsync(...answers: readonly LocalChatServerAnswer[]): Promise<LocalTurn> {
    return new LocalTurn((await LocalChatServer.start()).answer(...answers));
  }

  public seeImages(): void {
    writeFileSync(this.models.resolve("sources.json"), JSON.stringify([{ name: "Fake", address: this.server.address, images: true }]));
  }

  public runAsync(mode: string | null, prompt: string = "Go.", resume: string | null = null, tools: TurnTools | null = null,
    attachments: readonly MessageAttachment[] = []): Promise<TurnResult> {
    const request = new TurnRequest(null, this.directory.path, prompt, new RequestedSettings("local", null, null, null, mode), resume, attachments, null, null, {}, false,
      tools);
    return this.adapter.runTurn(request, this.listener, new AbortController().signal);
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.adapter.shutdown();
    await this.server[Symbol.asyncDispose]();
    this.directory[Symbol.dispose]();
    this.models[Symbol.dispose]();
  }
}
