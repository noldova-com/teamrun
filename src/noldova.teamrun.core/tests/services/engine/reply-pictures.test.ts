/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { mock } from "node:test";
import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, TaskStart, TurnDetail } from "@noldova/teamrun.core";
import {
  type Chat, ChatFolderAttachParams, ChatPlanFirstParams, DetailKind, type Message, type MessageDetail, MessageIdParams, MessageSendParams, MessageStatus,
  PictureSize, type Project, ReplyPlan, RequestedSettings, Resources as ProtocolResources, ShownSize, WrittenImageReader
} from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ReplyPicturesTests {
  private static readonly png: Buffer = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(8)]);
  private static readonly sizes: readonly PictureSize[] = [new PictureSize("/work/sun.png", new ShownSize(120, 60))];

  @TestMethod
  public async addsTheSizesOfThePicturesAReplyDrawsWroteAndSavedAfterItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const extra = join(dirname(project.rootPath), "extra");
    const [wrote, saved, far] = [join(project.rootPath, "wrote.png"), join(project.rootPath, "saved.png"), join(extra, "far.png")];
    for (const path of [join(project.rootPath, "drawn.png"), wrote, saved, far])
      ReplyPicturesTests.write(path, ReplyPicturesTests.png);
    ReplyPicturesTests.write(join(project.rootPath, "fake.png"), Buffer.from("not an image"));
    ReplyPicturesTests.write(join(dirname(project.rootPath), "outside.png"), ReplyPicturesTests.png);
    await host.chats.addFolderAsync(new ChatFolderAttachParams(chat.id, extra), t => host.projects.checkFolderAsync(t, null));
    host.adapter.steps = [
      new TurnDetail(DetailKind.FileChange, "Wrote it", { changes: [{ path: wrote, kind: "add" }], status: "completed" }, "w1"),
      new TurnDetail(DetailKind.Note, "Generated image", { itemType: "imageGeneration", savedPath: saved, imageData: null, mediaType: "image/png" }, null),
      new TurnDetail(DetailKind.Text, `![a](drawn.png) ![b](${far.replaceAll("\\", "/")}) ![c](fake.png) ![d](missing.png) ![e](../outside.png)`, null, null)
    ];

    const reply = await ReplyPicturesTests.sendAsync(host, chat);

    const found = new WrittenImageReader().markdownImagePathsIn(reply, project.rootPath, [extra]);
    Assert.areEqual([found[0], found[1], wrote, saved].map(t => `${t} 2x3`).join("\n"),
      reply.pictureSizes.map(t => `${t.path} ${t.size.width}x${t.size.height}`).join("\n"));
    Assert.isFalse(host.log.lines.some(t => t.includes("pictures")));
  }

  @TestMethod
  public async keepsEachPictureOfTwoStepsThatRunAtTheSameTimeInAFileOfItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.steps = [
      ReplyPicturesTests.pictureStep("one", null), ReplyPicturesTests.pictureStep("two", null),
      ReplyPicturesTests.pictureStep("one", "first picture"), ReplyPicturesTests.pictureStep("two", "second picture"),
      ReplyPicturesTests.pictureStep("three", "third picture")
    ];

    const reply = await ReplyPicturesTests.sendAsync(host, chat);

    const files = reply.details.map(t => ReplyPicturesTests.storedPathOf(t)).filter(t => !Object.isUndefined(t));
    Assert.areEqual("first picture, second picture, third picture", files.map(t => readFileSync(t, "utf8")).join(", "));
  }

  @TestMethod
  public async keepsAPictureThatArrivesWithItsStepUnderTheStepItBelongsTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.steps = [ReplyPicturesTests.pictureStep("outer", null), ReplyPicturesTests.pictureStep("inner", "a picture", "outer")];

    const reply = await ReplyPicturesTests.sendAsync(host, chat);

    const [outer, inner] = reply.details;
    Assert.isDefined(outer);
    Assert.areEqual(outer.sequence, inner?.parentSequence);
  }

  @TestMethod
  public async addsNoMoreSizesThanTheLimitAndNoneToAReplyWithoutPictures(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project: Project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const names = Array.from({ length: ProtocolResources.maximumPictureSizes + 1 }, (_, i) => `${i}.png`);
    for (const name of names)
      ReplyPicturesTests.write(join(project.rootPath, name), ReplyPicturesTests.png);
    host.adapter.steps = [new TurnDetail(DetailKind.Text, names.map(t => `![it](${t})`).join(" "), null, null)];
    const many = await ReplyPicturesTests.sendAsync(host, chat);
    host.adapter.steps = [];

    const none = await ReplyPicturesTests.sendAsync(host, chat);

    Assert.areEqual(ProtocolResources.maximumPictureSizes, many.pictureSizes.length);
    Assert.areEqual(0, none.pictureSizes.length);
  }

  @TestMethod
  public async endsTheReplyAndLogsWhyWhenTheSizesCannotBeSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    ReplyPicturesTests.write(join(project.rootPath, "drawn.png"), ReplyPicturesTests.png);
    await host.context.database.connection.executeAsync(new SqlQuery("CREATE TRIGGER refusedSizes BEFORE UPDATE ON messages "
      + "WHEN json_type(new.json, '$.pictureSizes') IS NOT NULL BEGIN SELECT raise(ABORT, 'refused'); END"));
    host.adapter.steps = [new TurnDetail(DetailKind.Text, "![a](drawn.png)", null, null)];

    const reply = await ReplyPicturesTests.sendAsync(host, chat);

    Assert.areEqual(0, reply.pictureSizes.length);
    Assert.areEqual(1, host.log.lines.filter(t => t.includes(`The sizes of a reply's pictures in the chat ${chat.id} weren't saved`)).length);
  }

  @TestMethod
  public async logsAFaultThatIsNeitherARefusalNorAFileErrorAndKeepsTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    ReplyPicturesTests.write(join(project.rootPath, "drawn.png"), ReplyPicturesTests.png);
    host.adapter.steps = [new TurnDetail(DetailKind.Text, "![a](drawn.png)", null, null)];
    const drawn = join(project.rootPath, "drawn.png");
    host.pictureReads.failNext(drawn, new RangeError("broken"));

    const reply = await ReplyPicturesTests.sendAsync(host, chat);

    Assert.areEqual(drawn, host.pictureReads.paths.join());
    Assert.areEqual(0, reply.pictureSizes.length);
    Assert.areEqual(1, host.log.lines.filter(t => t === Resources.formatPictureSizesNotKept(chat.id, "RangeError")).length);
  }

  @TestMethod
  public async endsTheReplyAndSizesTheNextFoldersPictureWhileADriveDoesNotAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const extra = join(dirname(project.rootPath), "extra");
    const [stuck, far] = [join(project.rootPath, "stuck.png"), join(extra, "far.png")];
    ReplyPicturesTests.write(far, ReplyPicturesTests.png);
    await host.chats.addFolderAsync(new ChatFolderAttachParams(chat.id, extra), t => host.projects.checkFolderAsync(t, null));
    host.pictureReads.hold(stuck);
    host.adapter.steps = [new TurnDetail(DetailKind.Text, `![a](stuck.png) ![b](next.png) ![c](${far.replaceAll("\\", "/")})`, null, null)];

    const waiting = await ReplyPicturesTests.sendUntilAsync(host, chat, stuck);
    host.timer.advance(1_000);
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(waiting.id);

    Assert.areEqual(MessageStatus.Completed, waiting.status);
    Assert.areEqual(0, waiting.pictureSizes.length);
    Assert.areEqual(new WrittenImageReader().markdownImagePathsIn(waiting, project.rootPath, [extra])[2], reply?.pictureSizes.map(t => t.path).join());
    Assert.areEqual([stuck, far].join(), host.pictureReads.paths.map(t => join(t)).join());
    Assert.isFalse(host.log.lines.some(t => t.includes("pictures")));
  }

  @TestMethod
  public async stopsWithTheRuntimeWhileADriveDoesNotAnswerAndReadsNoMorePictures(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const stuck = join(project.rootPath, "stuck.png");
    ReplyPicturesTests.write(join(project.rootPath, "next.png"), ReplyPicturesTests.png);
    host.pictureReads.hold(stuck);
    host.adapter.steps = [new TurnDetail(DetailKind.Text, "![a](stuck.png) ![b](next.png)", null, null)];
    const waiting = await ReplyPicturesTests.sendUntilAsync(host, chat, stuck);

    await host.engine.shutdown();

    Assert.areEqual(MessageStatus.Completed, waiting.status);
    Assert.areEqual(stuck, host.pictureReads.paths.join());
    Assert.areEqual(0, (await host.messages.findAsync(waiting.id))?.pictureSizes.length);
  }

  @TestMethod
  public async readsNoFileOutsideTheChatsFoldersWhateverPathTheReplyNames(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    const outside = join(dirname(project.rootPath), "outside");
    const scratch = host.context.chatScratch.prepare(chat.id);
    const others = host.context.chatScratch.prepare(other.id);
    for (const folder of [outside, others, scratch])
      ReplyPicturesTests.write(join(folder, "secret.png"), ReplyPicturesTests.png);
    symlinkSync(outside, join(project.rootPath, "linked"), "junction");
    const secret = join(outside, "secret.png");
    const drawn = [secret, "../outside/secret.png", join(others, "secret.png"), `${scratch}/../${other.id}/secret.png`, "//server/share/secret.png",
      "file:///secret.png", "linked/secret.png", join(scratch, "secret.png")].map(t => t.replaceAll("\\", "/"));
    host.adapter.steps = [
      new TurnDetail(DetailKind.FileChange, "Wrote it", { changes: [{ path: secret, kind: "add" }], status: "completed" }, "w1"),
      new TurnDetail(DetailKind.Note, "Generated image", { itemType: "imageGeneration", savedPath: secret, imageData: null, mediaType: "image/png" }, null),
      new TurnDetail(DetailKind.Text, drawn.map(t => `![it](<${t}>)`).join(" "), null, null)
    ];

    const reply = await ReplyPicturesTests.sendAsync(host, chat);

    Assert.areEqual([join(project.rootPath, "linked", "secret.png"), join(scratch, "secret.png")].join(), host.pictureReads.paths.map(t => join(t)).join());
    Assert.areEqual(join(scratch, "secret.png"), reply.pictureSizes.map(t => join(t.path)).join());
  }

  @TestMethod
  public async keepsTheSizesSavedWhileAnApprovedPlansMessageIsRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ReplyPicturesTests.plan(host);
    const chat = await host.createChatAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy").toJson(), "plan-text")];
    const reply = await ReplyPicturesTests.sendAsync(host, chat, "ask");
    const send = mock.method(host.engine, "sendAsync", async () => {
      Assert.isTrue(await host.messages.addPictureSizesAsync(reply.id, ReplyPicturesTests.sizes));
      throw new RangeError("refused");
    });

    await Assert.throwsAsync(() => host.engine.approvePlanAsync(new MessageIdParams(reply.id)), RangeError);
    send.mock.restore();

    const stored = await host.messages.findAsync(reply.id);
    Assert.areEqual(JSON.stringify(reply.withPictureSizes(ReplyPicturesTests.sizes).toJson()), JSON.stringify(stored?.toJson()));
  }

  @TestMethod
  public async keepsTheSizesSavedBeforeAStoppedRunsNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ReplyPicturesTests.plan(host);
    const chat = await host.createChatAsync();
    host.adapter.afterDetails = () => host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("server", "npm start", () => Promise.resolve()));
    const reply = await ReplyPicturesTests.sendAsync(host, chat, "ask");
    host.adapter.refusedPlans = ["session-1"];
    const cancel = host.engine.cancelAsync.bind(host.engine);
    const stop = mock.method(host.engine, "cancelAsync", async (params: MessageIdParams) => {
      const stopped = await cancel(params);
      Assert.isTrue(await host.messages.addPictureSizesAsync(reply.id, ReplyPicturesTests.sizes));
      return stopped;
    });

    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    stop.mock.restore();

    const stored = await host.messages.findAsync(reply.id);
    Assert.areEqual(1, stop.mock.callCount());
    Assert.areEqual(Resources.formatPlanFirstNotConfirmed(host.adapter.descriptor.displayName), String(stored?.details.at(-1)?.text));
    Assert.areEqual(JSON.stringify(ReplyPicturesTests.sizes), JSON.stringify(stored?.pictureSizes));
  }

  private static plan(host: CoreHost): void {
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
  }

  private static pictureStep(id: string, picture: string | null, parent: string | null = null): TurnDetail {
    const image = Object.isNull(picture) ? {} : { imageData: Buffer.from(picture).toString("base64"), mediaType: "image/png" };
    return new TurnDetail(DetailKind.Note, "Make a picture", { tool: "other", ...image }, id, parent);
  }

  private static storedPathOf(detail: MessageDetail): string | undefined {
    return detail.kind === DetailKind.Note ? JsonReader.fromValue(detail.payload).readOptionalString("storedPath") : undefined;
  }

  private static write(path: string, data: Buffer): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  }

  private static async sendUntilAsync(host: CoreHost, chat: Chat, path: string): Promise<Message> {
    const provider = await host.providerOfAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Draw", null, null),
      new RequestedSettings("fake", null, null, null, null), provider.id));
    while (!host.pictureReads.paths.includes(path))
      await ChangeSignal.next();
    const [reply] = sent.replies;
    const read = Object.isUndefined(reply) ? null : await host.messages.findAsync(reply.id);
    Assert.isNotNull(read);
    return read;
  }

  private static async sendAsync(host: CoreHost, chat: Chat, mode: string | null = null): Promise<Message> {
    const provider = await host.providerOfAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Draw", null, null),
      new RequestedSettings("fake", null, null, null, mode), provider.id));
    await host.engine.waitForIdle();
    const [reply] = sent.replies;
    const read = Object.isUndefined(reply) ? null : await host.messages.findAsync(reply.id);
    Assert.isNotNull(read);
    Assert.areEqual(MessageStatus.Completed, read.status);
    return read;
  }
}
