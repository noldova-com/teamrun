/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { mkdirSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join, sep } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ToolPaths, TurnRequest } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ApprovalKind, AuthStatus, Provider, RequestedSettings } from "@noldova/teamrun.protocol";
import { AcpRequestException, AcpTerminals, AppServerClientInfo, CursorImageReader, GrokHome, GrokImageReader, LocalAdapter, Resources, ScratchFolder, StartedProcess }
  from "@noldova/teamrun.providers";

import { LocalChatServer } from "../fixtures/local-chat-server.fixture.js";
import { RecordingTurnListener } from "../fixtures/recording-turn-listener.fixture.js";
import { SettledProcessTree } from "../fixtures/settled-process-tree.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";
import { TrackedProcessStarter } from "../fixtures/tracked-process-starter.fixture.js";

class DiskLooks implements Disposable {
  private readonly exists = mock.method(fs, "existsSync");
  private readonly entries = mock.method(fs, "lstatSync");
  private readonly states = mock.method(fs, "statSync");
  private readonly contents = mock.method(fs, "readFileSync");
  private readonly opened = mock.method(fs, "openSync");
  private readonly nativeRealPaths = mock.method(fs.realpathSync, "native");
  private readonly realPaths = mock.method(fs, "realpathSync");

  public constructor() {
    syncBuiltinESMExports();
  }

  public at(isMeant: (path: string) => boolean): string {
    return [this.exists, this.entries, this.states, this.contents, this.opened, this.nativeRealPaths, this.realPaths]
      .flatMap(t => t.mock.calls.map(u => String(u.arguments[0]))).filter(isMeant).join("|");
  }

  public [Symbol.dispose](): void {
    for (const look of [this.exists, this.entries, this.states, this.contents, this.opened, this.nativeRealPaths, this.realPaths])
      look.mock.restore();
    syncBuiltinESMExports();
  }
}

class LeftAloneFolder implements Disposable {
  public readonly path: string;
  private readonly reach: ReturnType<typeof mock.method>;
  private readonly disk: DiskLooks = new DiskLooks();

  public constructor(path: string) {
    this.path = path;
    this.reach = mock.method(ToolPaths.prototype, "reach", (t: string): string | null => this.holds(t) ? null : t);
  }

  public get looks(): string {
    return this.disk.at(t => this.holds(t));
  }

  public [Symbol.dispose](): void {
    this.disk[Symbol.dispose]();
    this.reach.mock.restore();
  }

  private holds(path: string): boolean {
    return path === this.path || path.startsWith(this.path + sep);
  }
}

@TestClass
export class LeftAlonePathsTests {
  private static readonly PNG: Buffer = Buffer.from("89504e470d0a1a0a", "hex");

  @TestMethod
  public holdsNoPathLeftAloneInTheScratchFolder(): void {
    using folder = new TemporaryDirectory();
    const scratch = folder.resolve("scratch");
    using away = new LeftAloneFolder(LeftAlonePathsTests.folder(join(scratch, "away")));

    Assert.areEqual("true,false", [join(scratch, "a.js"), join(away.path, "a.js")].map(t => ScratchFolder.holds(scratch, t)).join(","));
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  public readsNoGrokImageLeftAlone(): void {
    using directory = new TemporaryDirectory();
    const images = LeftAlonePathsTests.folder(directory.resolve(Resources.grokSessionsDirectory, "%2Fwork", "s-1", Resources.grokImagesDirectory));
    const path = LeftAlonePathsTests.image(images);
    const reader = new GrokImageReader(new GrokHome({ GROK_HOME: directory.path }, "/former"));
    const tool = JsonReader.fromValue({ toolCallId: "t", status: "completed", rawOutput: { type: "ImageGen", path, filename: "1.png" } });
    Assert.isNotNull(reader.read(tool, "s-1", null));

    using away = new LeftAloneFolder(images);

    Assert.isNull(reader.read(tool, "s-1", null));
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  public readsNoCursorImageLeftAlone(): void {
    using directory = new TemporaryDirectory();
    const images = LeftAlonePathsTests.folder(directory.resolve("chat", "away"));
    const reader = new CursorImageReader([]);
    const notification = JsonReader.fromValue({ sessionId: "s-1", toolCallId: "g1", description: "A flat icon", filePath: LeftAlonePathsTests.image(images) });
    Assert.isNotNull(reader.read(notification, "s-1", null, directory.resolve("chat")));

    using away = new LeftAloneFolder(images);

    Assert.isNull(reader.read(notification, "s-1", null, directory.resolve("chat")));
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  public async startsNoTerminalInAFolderLeftAlone(): Promise<void> {
    using directory = new TemporaryDirectory();
    using away = new LeftAloneFolder(LeftAlonePathsTests.folder(directory.resolve("away")));
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => new StartedProcess(), readEnvironmentAsync: own => Promise.resolve(own) },
      new ManualTimer(), directory.path, () => ({}), null, new SettledProcessTree(), "linux");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));

    const refused = await Assert.throwsAsync(() => terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node", cwd: away.path })),
      AcpRequestException);

    Assert.areEqual(Resources.formatAcpTerminalOutside("Agent", away.path), refused.message);
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  public async asksBeforeALocalModelReadsAFolderLeftAloneAndListsItsNameWithoutLookingAtItAsync(): Promise<void> {
    using directory = new TemporaryDirectory();
    using profile = new TemporaryDirectory();
    LeftAlonePathsTests.folder(directory.resolve("near"));
    using away = new LeftAloneFolder(LeftAlonePathsTests.folder(directory.resolve("away")));
    await using server = await LocalChatServer.start();
    server.answer({ calls: [{ name: "list_files", arguments: { path: "." } }, { name: "read_file", arguments: { path: "away/a.txt" } }] });
    const adapter = new LocalAdapter({}, new TrackedProcessStarter(), new AppServerClientInfo("teamrun", "TeamRun", "1.0.0"));
    const provider = new Provider("p1", "local", "Fake", profile.path, AuthStatus.LoggedIn, null, null, null, null, "2026-12-10T00:00:00Z", true, false, null, null,
      server.address);
    const listener = new RecordingTurnListener();
    listener.decisions.push("deny");

    await adapter.runTurn(new TurnRequest(provider, directory.path, "Go.", new RequestedSettings("local", null, null, null, "ask"), null), listener,
      new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([[ApprovalKind.Tool, "read_file"]]), JSON.stringify(listener.asks.map(t => [t.kind, t.nativeKind])));
    Assert.areEqual(JSON.stringify([["away", "near/"], ["The person denied this."]]),
      JSON.stringify(server.messages(1).slice(-2).map(t => String(t["content"]).split("\n").sort())));
    Assert.areEqual(String.empty, away.looks);
  }

  private static folder(path: string): string {
    mkdirSync(path, { recursive: true });
    return path;
  }

  private static image(folder: string): string {
    const path = join(folder, "1.png");
    writeFileSync(path, LeftAlonePathsTests.PNG);
    return path;
  }
}
