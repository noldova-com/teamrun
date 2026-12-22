/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatScratchService, RequestDispatcher, Resources, ScratchMeter, type TurnRequest } from "@noldova/teamrun.core";
import { ChatCreateParams, ChatIdParams, ChatScratch, ChatScratchCleanParams, ChatScratchMeasureParams, CommandStartParams, MessageSendParams, MethodName,
  Request, RequestedSettings, SenderEnvironment, SubAgentStartParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ChatScratchServiceTests {
  @TestMethod
  public async readsWhatIsAtTheTopOfAChatsFolderWithALinkAsALink(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const missing = await host.scratch.readAsync(new ChatIdParams(id));
    const folder = ChatScratchServiceTests.fill(host, id);

    const read = ChatScratch.fromJson(await ChatScratchServiceTests.answerAsync(host, MethodName.ChatScratchRead, new ChatIdParams(id).toJson()));

    Assert.isFalse(missing.exists);
    Assert.areEqual(folder, missing.path);
    Assert.isTrue(read.exists);
    Assert.areEqual(folder, read.path);
    Assert.isNull(read.size);
    Assert.areEqual("builds:Folder:null,link:Link:own,notes.md:File:5",
      read.items.map(t => `${t.name}:${t.kind}:${t.name === "link" ? "own" : t.size}`).sort().join());
    Assert.isTrue(read.items.every(t => !Number.isNaN(Date.parse(t.changedAt))));
  }

  @TestMethod
  public async countsAFolderOnceAMinuteAndAnItemEachTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const measureAsync = async (name: string | null): Promise<unknown> =>
      await ChatScratchServiceTests.answerAsync(host, MethodName.ChatScratchMeasure, new ChatScratchMeasureParams(id, name).toJson());
    Assert.areEqual(0, await measureAsync(null));
    const folder = host.context.chatScratch.prepare(id);
    writeFileSync(join(folder, "a.txt"), "123");

    const first = await measureAsync(null);
    writeFileSync(join(folder, "b.txt"), "1234");
    const kept = await measureAsync(null);
    const item = await measureAsync("b.txt");
    const listed = await host.scratch.listAsync();
    host.timer.advance(Resources.scratchSizeKeptTime);
    const again = await measureAsync(null);

    Assert.areEqual("3,3,4,7", [first, kept, item, again].join());
    Assert.areEqual(`${id}:3`, listed.map(t => `${t.chatId}:${t.size}`).join());
    Assert.areEqual(7, (await host.scratch.readAsync(new ChatIdParams(id))).size);
  }

  @TestMethod
  public async answersOtherRequestsWhileItCountsAVeryLargeFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = host.context.chatScratch.prepare(id);
    for (let index = 0; index < 5_000; index++)
      writeFileSync(join(folder, `${index}.txt`), "1");
    let counted = false;

    const count = host.scratch.measureAsync(new ChatScratchMeasureParams(id)).finally(() => {
      counted = true;
    });
    let answers = 0;
    for (; !counted && answers < 20; answers++)
      await ChatScratchServiceTests.answerAsync(host, MethodName.ChatScratchRead, new ChatIdParams(other.id).toJson());

    Assert.areEqual(20, answers);
    Assert.isFalse(counted);
    Assert.areEqual(5_000, await count);
  }

  @TestMethod
  public async listsOnlyChatsThatAreThereAndWhoseFolderHoldsSomething(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const full = await host.chats.createAsync(new ChatCreateParams(null, null));
    const empty = await host.chats.createAsync(new ChatCreateParams(null, null));
    const linked = await host.chats.createAsync(new ChatCreateParams(null, null));
    writeFileSync(join(host.context.chatScratch.prepare(full.id), "a.txt"), "1");
    writeFileSync(join(host.context.chatScratch.prepare("gone"), "a.txt"), "1");
    host.context.chatScratch.prepare(empty.id);
    symlinkSync(host.context.chatScratch.pathOf(full.id), host.context.chatScratch.pathOf(linked.id), "junction");

    Assert.areEqual(JSON.stringify([{ chatId: full.id, size: null }]),
      JSON.stringify(await ChatScratchServiceTests.answerAsync(host, MethodName.ChatScratchList, null)));
    await Assert.throwsAsync(() => host.scratch.listAsync(AbortSignal.abort()), Error);
  }

  @TestMethod
  public async movesOnlyTheNamedItemsAndLeavesWhatALinkPointsTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = ChatScratchServiceTests.fill(host, id);
    host.trash.refused.add("notes.md");
    await host.scratch.measureAsync(new ChatScratchMeasureParams(id));

    const result = await ChatScratchServiceTests.answerAsync(host, MethodName.ChatScratchClean,
      new ChatScratchCleanParams(id, ["link", "notes.md", "gone.txt", "link"]).toJson());

    Assert.areEqual(JSON.stringify({ moved: ["link"], refused: ["notes.md"] }), JSON.stringify(result));
    Assert.areEqual("link,notes.md", host.trash.asked.join());
    Assert.areEqual("kept", readFileSync(join(host.directory.path, "outside", "kept.txt"), "utf8"));
    Assert.isTrue(existsSync(join(folder, "builds")) && existsSync(join(folder, "notes.md")) && !existsSync(join(folder, "link")));
    Assert.isNull((await host.scratch.readAsync(new ChatIdParams(id))).size);
  }

  @TestMethod
  public async leavesAnItemThatWentMeanwhileOutAndOneTheTrashFailsOnInPlace(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = ChatScratchServiceTests.fill(host, id);
    host.trash.onMove = name => {
      if (name === "builds")
        renameSync(join(folder, name), join(host.directory.path, "elsewhere"));
      return name === "notes.md" ? Promise.reject(new RangeError("secret-name")) : Promise.resolve();
    };

    const result = await host.scratch.cleanAsync(new ChatScratchCleanParams(id, ["builds", "notes.md"]));

    Assert.areEqual("|notes.md", `${result.moved.join()}|${result.refused.join()}`);
    Assert.isTrue(existsSync(join(folder, "notes.md")));
    Assert.isTrue(host.log.lines.some(t => t.includes(id) && t.includes("RangeError") && !t.includes("notes.md")));
  }

  @TestMethod
  public async touchesNothingOnceTheFolderIsALink(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = ChatScratchServiceTests.fill(host, id);
    host.trash.onMove = name => {
      if (name === "notes.md") {
        renameSync(folder, join(host.directory.path, "moved-away"));
        symlinkSync(join(host.directory.path, "outside"), folder, "junction");
      }
      return Promise.resolve();
    };
    writeFileSync(join(host.directory.path, "outside", "builds"), "kept");

    const during = await host.scratch.cleanAsync(new ChatScratchCleanParams(id, ["notes.md", "builds"]));
    const after = await host.scratch.cleanAsync(new ChatScratchCleanParams(id, ["kept.txt"]));

    Assert.areEqual("||", [during.moved.join(), during.refused.join(), after.moved.join()].join("|"));
    Assert.areEqual("notes.md", host.trash.asked.join());
    Assert.isFalse((await host.scratch.readAsync(new ChatIdParams(id))).exists);
    Assert.areEqual(0, await host.scratch.measureAsync(new ChatScratchMeasureParams(id, "kept.txt")));
    Assert.isTrue(existsSync(join(host.directory.path, "outside", "kept.txt")));
  }

  @TestMethod
  @TestData("../outside")
  @TestData("..")
  @TestData(".")
  @TestData("builds/a.o")
  @TestData("a\0b")
  public async refusesANameThatIsAPath(name: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    ChatScratchServiceTests.fill(host, id);

    Assert.areEqual("InvalidParams",
      await ChatScratchServiceTests.refusalAsync(host, MethodName.ChatScratchClean, new ChatScratchCleanParams(id, ["notes.md", name])));
    Assert.areEqual("InvalidParams", await ChatScratchServiceTests.refusalAsync(host, MethodName.ChatScratchMeasure, new ChatScratchMeasureParams(id, name)));
    Assert.areEqual(0, host.trash.asked.length);
  }

  @TestMethod
  public async refusesAnUnknownChatAndACleaningWithoutATrash(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const without = new ChatScratchService(host.context, host.chats, host.messages, host.engine, null);

    for (const [method, params] of [[MethodName.ChatScratchRead, new ChatIdParams("x")], [MethodName.ChatScratchMeasure, new ChatScratchMeasureParams("x")],
      [MethodName.ChatScratchClean, new ChatScratchCleanParams("x", [])]] as const)
      Assert.areEqual("NotFound", await ChatScratchServiceTests.refusalAsync(host, method, params));
    Assert.areEqual(Resources.scratchTrashUnavailable, (await Assert.throwsAsync(() => without.cleanAsync(new ChatScratchCleanParams(id, [])), Error)).message);
  }

  @TestMethod
  public async refusesWhileAReplyRunsAndWhileItsCommandGoesOnThenMoves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = ChatScratchServiceTests.fill(host, id);
    const params = new ChatScratchCleanParams(id, ["notes.md"]);
    const during: string[] = [];
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (host.commands.started.length === 0 && !Object.isNull(token)) {
        during.push(await ChatScratchServiceTests.refusalAsync(host, MethodName.ChatScratchClean, params));
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
      }
    };
    await ChatScratchServiceTests.sendAsync(host, id);
    await host.engine.waitForIdle();
    during.push(await ChatScratchServiceTests.refusalAsync(host, MethodName.ChatScratchClean, params));

    Assert.areEqual("Conflict,Conflict", during.join());
    Assert.areEqual(0, host.trash.asked.length);
    Assert.isTrue(existsSync(join(folder, "notes.md")));
  }

  @TestMethod
  public async startsAReplySentDuringACleaningOnlyAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    ChatScratchServiceTests.fill(host, id);
    const order: string[] = [];
    host.adapter.holdTurn = () => {
      order.push("turn");
      return Promise.resolve();
    };
    host.trash.onMove = async name => {
      if (name === "builds")
        await ChatScratchServiceTests.sendAsync(host, id);
      await new Promise(resolve => setTimeout(resolve, 50));
      order.push(name);
    };

    const result = await host.scratch.cleanAsync(new ChatScratchCleanParams(id, ["builds", "notes.md"]));
    await host.engine.waitForIdle();

    Assert.areEqual("builds,notes.md", result.moved.join());
    Assert.areEqual("builds,notes.md,turn", order.join());
  }

  @TestMethod
  public async countsAHelperThatOutlivesItsReplyAsAUserOfTheFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    ChatScratchServiceTests.fill(host, id);
    const helper = Promise.withResolvers<void>();
    let started = false;
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        await helper.promise;
        return;
      }
      if (!started) {
        started = true;
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, Resources.helperAgent, "Look around", "Look"));
      }
    };
    await ChatScratchServiceTests.sendAsync(host, id);
    await host.adapter.requested(2);
    const release = host.context.scratchActivity.tryClean(id);
    const refusal = await ChatScratchServiceTests.refusalAsync(host, MethodName.ChatScratchClean, new ChatScratchCleanParams(id, ["notes.md"]));
    helper.resolve();
    await host.runsEndAsync();

    Assert.isNull(release);
    Assert.areEqual("Conflict", refusal);
    Assert.areEqual(0, host.trash.asked.length);
  }

  @TestMethod
  public async keepsNoSizeCountedAcrossACleaning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    ChatScratchServiceTests.fill(host, id);
    const counted = Promise.withResolvers<number>();
    const began = Promise.withResolvers<void>();
    const held = mock.method(ScratchMeter.prototype, "measureAsync", () => {
      began.resolve();
      return counted.promise;
    });
    const counting = host.scratch.measureAsync(new ChatScratchMeasureParams(id));
    await began.promise;
    held.mock.restore();

    await host.scratch.cleanAsync(new ChatScratchCleanParams(id, ["notes.md"]));
    counted.resolve(99);

    Assert.areEqual(99, await counting);
    Assert.isNull((await host.scratch.readAsync(new ChatIdParams(id))).size);
  }

  @TestMethod
  public async knowsNoneOfItsMethodsWithoutTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages, host.approvals, host.engine, host.teammates);

    for (const method of [MethodName.ChatScratchList, MethodName.ChatScratchRead, MethodName.ChatScratchMeasure, MethodName.ChatScratchClean])
      Assert.areEqual("UnknownMethod", (await without.dispatch(new Request("r", method, null))).info?.name);
  }

  private static fill(host: CoreHost, chatId: string): string {
    const folder = host.context.chatScratch.prepare(chatId);
    const outside = join(host.directory.path, "outside");
    mkdirSync(join(folder, "builds"));
    mkdirSync(outside);
    writeFileSync(join(folder, "builds", "a.o"), "1234567");
    writeFileSync(join(folder, "notes.md"), "notes");
    writeFileSync(join(outside, "kept.txt"), "kept");
    symlinkSync(outside, join(folder, "link"), "junction");
    return folder;
  }

  private static async sendAsync(host: CoreHost, chatId: string): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chatId, "Go", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
  }

  private static async answerAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }

  private static async refusalAsync(host: CoreHost, method: MethodName,
    params: ChatIdParams | ChatScratchCleanParams | ChatScratchMeasureParams): Promise<string> {
    return (await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(params.toJson())))).info?.name ?? "none";
  }
}
