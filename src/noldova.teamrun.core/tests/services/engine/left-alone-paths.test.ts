/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join, sep } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, Skip, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CommandWrites, KnownDrive, KnownDrives, Resources, ToolPaths, ToolWindows, TurnDetail, TurnOutcome, TurnResult, TurnWake } from "@noldova/teamrun.core";
import {
  ChatFolderAttachParams, DetailKind, type Message, type MessageDetail, MessageListParams, MessageSendParams, MessageStatus, ObservedSettings,
  RequestedSettings
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { ToolCall } from "../../fixtures/tool-call.fixture.js";

const windowsOnly = process.platform === "win32" ? (): void => undefined : Skip("Only Windows reads such a path as a network path.");

type ProviderShape = "claude" | "codex" | "acp" | "pi";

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

  public constructor(path: string, near: string | null = null) {
    this.path = path;
    const holds = (t: string): boolean => this.holds(t);
    this.reach = mock.method(ToolPaths.prototype, "reach", function(this: ToolPaths, t: string): string | null {
      return holds(t) && !this.folders.some(u => u === near) ? null : t;
    });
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

class UnreadableFile implements Disposable {
  private readonly states: ReturnType<typeof mock.method>;

  public constructor(path: string) {
    const read = fs.statSync;
    this.states = mock.method(fs, "statSync", (t: string, options: { throwIfNoEntry: false }) => {
      if (t === path)
        throw Object.assign(new Error("EPERM: operation not permitted"), { code: "EPERM", syscall: "stat" });
      return read(t, options);
    });
    syncBuiltinESMExports();
  }

  public [Symbol.dispose](): void {
    this.states.mock.restore();
    syncBuiltinESMExports();
  }
}

@TestClass
export class LeftAlonePathsTests {
  @TestMethod
  public neverLooksAtAFileLeftAloneAndSaysTheChangesAreIncomplete(): void {
    using directory = new TemporaryDataDirectory();
    const root = LeftAlonePathsTests.folder(join(directory.path, "repo"));
    const outside = LeftAlonePathsTests.folder(join(directory.path, "out"));
    using away = new LeftAloneFolder(LeftAlonePathsTests.folder(join(directory.path, "away")));
    const writes = new CommandWrites(root, Date.now());
    const paths = new ToolPaths([root]);

    writes.note({ writes: [join(away.path, "a.txt"), join(outside, "b.txt")], unnamedWrites: [] });
    writeFileSync(join(away.path, "a.txt"), "a\n");
    writeFileSync(join(outside, "b.txt"), "b\n");
    const evidence = writes.changesSince(() => false);

    Assert.isFalse(evidence.isComplete);
    Assert.areEqual(join(outside, "b.txt"), evidence.changes.map(t => t.path).join("|"));
    Assert.areEqual(away.path, CommandWrites.folderKey(away.path, paths));
    Assert.areEqual(join(away.path, "a.txt").toLowerCase(), CommandWrites.pathKey(join(away.path, "A.txt"), paths));
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  public leavesOutAFileThatCameToBeLeftAloneWhileTheReplyRan(): void {
    using directory = new TemporaryDataDirectory();
    const root = LeftAlonePathsTests.folder(join(directory.path, "repo"));
    const outside = LeftAlonePathsTests.folder(join(directory.path, "out"));
    const writes = new CommandWrites(root, Date.now());
    writes.note({ writes: [join(outside, "a.txt")], unnamedWrites: [] });
    writeFileSync(join(outside, "a.txt"), "a\n");

    using away = new LeftAloneFolder(outside);
    const evidence = writes.changesSince(() => false);

    Assert.isFalse(evidence.isComplete);
    Assert.areEqual(0, evidence.changes.length);
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  @windowsOnly
  public neverLooksAtANetworkPathInAnyFormOnWindows(): void {
    using directory = new TemporaryDataDirectory();
    const root = LeftAlonePathsTests.folder(join(directory.path, "repo"));
    const steps = [
      { writes: ["\\\\server.invalid\\share\\a.txt"], unnamedWrites: [] },
      { writes: ["//server.invalid/share/a.txt"], unnamedWrites: [] },
      { writes: ["\\\\?\\UNC\\server.invalid\\share\\a.txt"], unnamedWrites: [] },
      { cwd: "\\\\server.invalid\\share", writes: ["a.txt"], unnamedWrites: [] }
    ];
    using looks = new DiskLooks();

    for (const step of steps) {
      const writes = new CommandWrites(root, Date.now());
      writes.note(step);
      Assert.isFalse(writes.changesSince(() => false).isComplete);
    }

    Assert.areEqual(String.empty, looks.at(t => t.includes("server.invalid")));
  }

  @TestMethod
  @windowsOnly
  public neverLooksAtAFileOnADriveThatLeadsToAnotherShareOrIsNotKnownOnWindows(): void {
    using directory = new TemporaryDataDirectory();
    const root = LeftAlonePathsTests.folder(join(directory.path, "repo"));
    const steps = [
      { writes: ["Q:\\a.txt"], unnamedWrites: [] },
      { writes: ["\\\\?\\Q:\\a.txt"], unnamedWrites: [] },
      { cwd: "Q:\\plans", writes: ["a.txt"], unnamedWrites: [] },
      { writes: ["R:\\a.txt"], unnamedWrites: [] }
    ];
    const known = mock.method(KnownDrives.shared, "find", (letter: string) => letter === "Q" ? new KnownDrive("\\\\server.invalid\\share") : null);
    using looks = new DiskLooks();

    try {
      for (const step of steps) {
        const writes = new CommandWrites(root, Date.now());
        writes.note(step);
        Assert.isFalse(writes.changesSince(() => false).isComplete);
      }
    }
    finally {
      known.mock.restore();
    }

    Assert.areEqual(String.empty, looks.at(t => /\b[qr]:|server\.invalid/iu.test(t)));
  }

  @TestMethod
  public readsTheTimeOfTheNearestFolderInsteadOfAPathLeftAlone(): void {
    using directory = new TemporaryDataDirectory();
    const started = Date.now() + 24 * 60 * 60 * 1_000;
    const windows = new ToolWindows();
    windows.start("c1", started);
    windows.end("c1", started + 60_000);
    const path = join(LeftAlonePathsTests.folder(join(directory.path, "away")), "a.txt");
    writeFileSync(path, "x");
    const during = new Date(started + 30_000);
    utimesSync(path, during, during);
    Assert.isTrue(windows.covers(path, directory.path));

    using away = new LeftAloneFolder(dirname(path));

    Assert.isFalse(windows.covers(path, directory.path));
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  public saysTheChangesAreIncompleteWhenAFileItMayLookAtCannotBeRead(): void {
    using directory = new TemporaryDataDirectory();
    const root = LeftAlonePathsTests.folder(join(directory.path, "repo"));
    const file = join(LeftAlonePathsTests.folder(join(directory.path, "out")), "a.txt");
    const writes = new CommandWrites(root, Date.now());
    writes.note({ writes: [file], unnamedWrites: [] });
    writeFileSync(file, "a\n");

    using unreadable = new UnreadableFile(file);
    const evidence = writes.changesSince(() => false);

    Assert.isNotNull(unreadable);
    Assert.isFalse(evidence.isComplete);
    Assert.areEqual(0, evidence.changes.length);
  }

  @TestMethod
  public readsTheTimeOfTheNearestFolderInsteadOfAFileThatCannotBeRead(): void {
    using directory = new TemporaryDataDirectory();
    const started = Date.now() + 24 * 60 * 60 * 1_000;
    const windows = new ToolWindows();
    windows.start("c1", started);
    windows.end("c1", started + 60_000);
    const path = join(LeftAlonePathsTests.folder(join(directory.path, "out")), "a.txt");
    writeFileSync(path, "x");
    const during = new Date(started + 30_000);
    utimesSync(path, during, during);
    Assert.isTrue(windows.covers(path, directory.path));

    using unreadable = new UnreadableFile(path);

    Assert.isNotNull(unreadable);
    Assert.isFalse(windows.covers(path, directory.path));
  }

  @TestMethod
  @TestData("claude")
  @TestData("codex")
  @TestData("acp")
  @TestData("pi")
  public async saysAReplysChangesAreIncompleteWhenItsCommandNamesAPathLeftAloneAndNeverLooksAtIt(shape: ProviderShape): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("repo");
    using away = new LeftAloneFolder(join(project.rootPath, "away"));
    const file = join(away.path, "a.txt");
    const chat = await host.createChatAsync(project);
    const { open, close } = LeftAlonePathsTests.tool(shape, { writes: [file], unnamedWrites: [], outputWrites: [file] });
    host.adapter.steps = [open, () => writeFileSync(join(project.rootPath, "new.txt"), "new\n"), close,
      new TurnDetail(DetailKind.FileChange, "Edit", { status: "completed", changes: [{ path: file, kind: "update", diff: null }], files: [file] }, "edit-1")];

    const reply = await LeftAlonePathsTests.send(host, chat.id);

    Assert.areEqual(Resources.incompleteWorkingTreeEvidence, reply.details.filter(t => t.kind === DetailKind.Note && t.text.length > 0).map(t => t.text).join("|"));
    Assert.areEqual([file, join(project.rootPath, "new.txt")].join("|"), LeftAlonePathsTests.changedFiles(reply));
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async comparesAFileOnTheShareOfAnExtraFolderForASentMessageAndAWokenReply(isExtra: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("repo");
    const chat = await host.createChatAsync(project);
    const extra = LeftAlonePathsTests.folder(join(host.directory.path, "extra"));
    if (isExtra)
      await host.chats.addFolderAsync(new ChatFolderAttachParams(chat.id, extra), t => host.projects.checkFolderAsync(t, null));
    using away = new LeftAloneFolder(LeftAlonePathsTests.folder(join(host.directory.path, "away")), extra);
    const file = join(away.path, "a.txt");
    const { open, close } = LeftAlonePathsTests.tool("claude", { writes: [file], unnamedWrites: [] });
    host.adapter.steps = [open, () => writeFileSync(file, "a\n"), close];

    const reply = await LeftAlonePathsTests.send(host, chat.id);
    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null)) ?? null;
    Assert.isNotNull(wake);
    await wake.onDetailAsync(open);
    await wake.onDetailAsync(close);
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const woken = (await host.messages.listAsync(new MessageListParams(chat.id, null))).at(-1) ?? null;
    Assert.isNotNull(woken);

    Assert.areNotEqual(reply.id, woken.id);
    Assert.areEqual(MessageStatus.Completed, woken.status);
    Assert.areEqual(`${!isExtra},${!isExtra}`,
      [reply, woken].map(t => t.details.some(u => u.text === Resources.incompleteWorkingTreeEvidence)).join(","));
    Assert.areEqual(isExtra ? file : String.empty, LeftAlonePathsTests.changedFiles(reply));
    Assert.areEqual(isExtra, away.looks.length > 0);
  }

  @TestMethod
  public async namesAFolderLeftAloneAmongThoseOutsideTheChatsFolderWithoutLookingAtIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("repo");
    using away = new LeftAloneFolder(join(project.rootPath, "away"));
    const chat = await host.createChatAsync(project);
    const { open, close } = LeftAlonePathsTests.tool("claude", { writes: [], unnamedWrites: [away.path, project.rootPath] });
    host.adapter.steps = [open, close];

    const reply = await LeftAlonePathsTests.send(host, chat.id);

    Assert.areEqual(away.path, reply.details.flatMap(t => LeftAlonePathsTests.pathsOf(t, Resources.foldersField)).join("|"));
    Assert.areEqual(String.empty, away.looks);
  }

  @TestMethod
  public async countsNoImageLeftAloneAsTheReplysWhenItsTurnHasNoCheckpoint(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("repo");
    const images = ["away", "shots"].map(t => join(LeftAlonePathsTests.folder(join(project.rootPath, t)), "one.png"));
    for (const image of images)
      writeFileSync(image, "x");
    const chat = await host.createChatAsync(project);
    host.checkpoints.captureError = new Error("The folder couldn't be read.");
    using away = new LeftAloneFolder(join(project.rootPath, "away"));
    host.adapter.steps = [new TurnDetail(DetailKind.Command, "Bash", { tool: "Bash", input: { command: "ls" }, toolUseId: "use-ls", writes: [], unnamedWrites: [] }, "claude-ls"),
      new TurnDetail(DetailKind.Note, images.join("\n"), { toolUseId: "use-ls", isError: false }, "claude-ls-result")];

    const reply = await LeftAlonePathsTests.send(host, chat.id);

    Assert.areEqual(images.slice(1).join("|"), LeftAlonePathsTests.changedFiles(reply));
    Assert.areEqual(String.empty, away.looks);
  }

  private static folder(path: string): string {
    mkdirSync(path, { recursive: true });
    return path;
  }

  private static tool(shape: ProviderShape, reports: JsonObject): ToolCall {
    switch (shape) {
      case "claude":
        return new ToolCall(new TurnDetail(DetailKind.Command, "Bash", { tool: "Bash", input: { command: "true" }, toolUseId: "use-1", ...reports }, "claude-1"),
          new TurnDetail(DetailKind.Note, String.empty, { toolUseId: "use-1", isError: false }, "claude-1-result"));
      case "codex":
        return new ToolCall(new TurnDetail(DetailKind.Command, "true", { command: "true", status: "inProgress", exitCode: null, ...reports }, "codex-1"),
          new TurnDetail(DetailKind.Command, "true", { command: "true", status: "completed", exitCode: 0, ...reports }, "codex-1"));
      case "acp":
        return new ToolCall(new TurnDetail(DetailKind.Command, "true", { tool: "execute", status: "in_progress", ...reports }, "acp-tool-1"),
          new TurnDetail(DetailKind.Command, "true", { tool: "execute", status: "completed", ...reports }, "acp-tool-1"));
      case "pi":
        return new ToolCall(new TurnDetail(DetailKind.Command, "bash", { tool: "bash", input: { command: "true" }, toolUseId: "pi-1", ...reports }, "pi-1"),
          new TurnDetail(DetailKind.Command, "bash", { tool: "bash", input: { command: "true" }, toolUseId: "pi-1", output: String.empty, isError: false, ...reports }, "pi-1"));
    }
  }

  private static changedFiles(reply: Message): string {
    return reply.details.filter(t => t.kind === DetailKind.FileChange).flatMap(t => LeftAlonePathsTests.pathsOf(t, Resources.filesField)).join("|");
  }

  private static pathsOf(detail: MessageDetail, field: string): readonly string[] {
    const files = LeftAlonePathsTests.isJsonObject(detail.payload) ? detail.payload[field] : undefined;
    return Array.isArray(files) ? files.filter((t): t is string => Object.isString(t)) : [];
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static async send(host: CoreHost, chatId: string): Promise<Message> {
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Look", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(String(sent.replies[0]?.id));
    Assert.isNotNull(reply);
    return reply;
  }
}
