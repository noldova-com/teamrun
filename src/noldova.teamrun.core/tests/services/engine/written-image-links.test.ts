/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join, sep } from "node:path";
import { mock } from "node:test";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import { AttachmentContent, ChatFolderAttachParams, DetailKind, ErrorCode, Message, MessageAttachment, MessageAuthor, MessageDetail, MessageStatus,
  MethodName, Request, type Response, WrittenImageReader, WrittenImageReadParams } from "@noldova/teamrun.protocol";
import { CoreHost } from "../../fixtures/core-host.fixture.js";

class FollowedRead {
  public readonly result: unknown;
  public readonly paths: readonly string[];
  public readonly links: readonly string[];

  public constructor(result: unknown, paths: readonly string[], links: readonly string[]) {
    this.result = result;
    this.paths = paths;
    this.links = links;
  }
}

@TestClass
export class WrittenImageLinkTests {
  private static readonly png: Buffer = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);

  @TestMethod
  public async passesOverExtraFoldersWhoseLinksLeadOutsideOrLoopWithoutTouchingWhereTheyLeadForOneWhoseLinkStaysInside(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const outside = join(dirname(project.rootPath), "outside");
    const first = join(dirname(project.rootPath), "first");
    const looping = join(dirname(project.rootPath), "looping");
    const second = join(dirname(project.rootPath), "second");
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    for (const folder of [outside, first, looping, join(second, "real")])
      mkdirSync(folder, { recursive: true });
    writeFileSync(join(outside, "search.png"), Buffer.concat([png, Buffer.alloc(8)]));
    writeFileSync(join(second, "real", "search.png"), png);
    symlinkSync(outside, join(first, "captures"), "junction");
    symlinkSync(join(looping, "round"), join(looping, "captures"), "junction");
    symlinkSync(join(looping, "captures"), join(looping, "round"), "junction");
    symlinkSync(join(second, "real"), join(second, "captures"), "junction");
    for (const folder of [first, looping, second])
      await WrittenImageLinkTests.succeed(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, folder).toJson());
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "See ![search](captures/search.png).", null, "t")], null, "t", null, "t"));
    const image = WrittenImageLinkTests.found(new WrittenImageReader().markdownImagePathOf("captures/search.png", project.rootPath));
    const refused = [outside, ...[join(first, "captures"), join(looping, "captures"), join(looping, "round")].map(t => `${t}${sep}`)]
      .flatMap(t => [t, t.replace(dirname(project.rootPath), realpathSync(dirname(project.rootPath)))]);
    const kept = [join(second, "captures"), join(realpathSync(second), "captures")];

    const followed = await WrittenImageLinkTests.followedAsync(() => WrittenImageLinkTests.succeed(host, MethodName.WrittenImageRead,
      new WrittenImageReadParams(chat.id, "reply", image).toJson()));

    Assert.areEqual(JSON.stringify(new AttachmentContent("search.png", "image/png", png.length, png.toString("base64")).toJson()),
      JSON.stringify(AttachmentContent.fromJson(followed.result).toJson()));
    Assert.areEqual("", followed.paths.filter(t => refused.some(u => t.startsWith(u))).join(", "));
    Assert.isTrue(followed.paths.some(t => kept.some(u => t.startsWith(u))));
  }

  @TestMethod
  public async countsEveryLinkAPathPassesThroughAcrossItsPartsAndPassesOverAFolderWhosePathTakesMoreThanTheLimitForTheNext(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const over = join(dirname(project.rootPath), "over");
    const under = join(dirname(project.rootPath), "under");
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    await WrittenImageLinkTests.addChainAsync(host, chat.id, over, Resources.maximumLinkHops, Buffer.concat([png, Buffer.alloc(8)]));
    await WrittenImageLinkTests.addChainAsync(host, chat.id, under, 1, png);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "See ![search](captures/search.png).", null, "t")], null, "t", null, "t"));
    const image = WrittenImageLinkTests.found(new WrittenImageReader().markdownImagePathOf("captures/search.png", project.rootPath));

    const followed = await WrittenImageLinkTests.followedAsync(() => WrittenImageLinkTests.succeed(host, MethodName.WrittenImageRead,
      new WrittenImageReadParams(chat.id, "reply", image).toJson()));

    Assert.areEqual(JSON.stringify(new AttachmentContent("search.png", "image/png", png.length, png.toString("base64")).toJson()),
      JSON.stringify(AttachmentContent.fromJson(followed.result).toJson()));
    Assert.areEqual(Resources.maximumLinkHops, followed.links.filter(t => [over, realpathSync(over)].some(u => t.startsWith(`${u}${sep}`))).length);
  }

  @TestMethod
  public async readsAnImageAReplysMarkdownDrawsByItsFullPathFromTheChatsScratchFolderOrAnExtraFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const extra = join(dirname(project.rootPath), "extra");
    mkdirSync(extra);
    const paths = [join(host.context.chatScratch.prepare(chat.id), "shot.png"), join(extra, "chart.png")];
    for (const path of paths)
      writeFileSync(path, WrittenImageLinkTests.png);
    await WrittenImageLinkTests.succeed(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, extra).toJson());
    await WrittenImageLinkTests.replyAsync(host, chat.id, paths);

    for (const path of paths) {
      const read = AttachmentContent.fromJson(await WrittenImageLinkTests.succeed(host, MethodName.WrittenImageRead,
        new WrittenImageReadParams(chat.id, "reply", path).toJson()));
      const shared = MessageAttachment.fromJson(await WrittenImageLinkTests.succeed(host, MethodName.WrittenImageShare,
        new WrittenImageReadParams(chat.id, "reply", path).toJson()));
      Assert.areEqual(WrittenImageLinkTests.png.toString("base64"), read.data);
      Assert.areEqual(WrittenImageLinkTests.png.toString("base64"), readFileSync(shared.path).toString("base64"));
    }
  }

  @TestMethod
  public async readsAnImageWhoseAddressLeadsThroughParentSegmentsIntoTheProjectOrAnExtraFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const extra = join(dirname(project.rootPath), "extra");
    mkdirSync(extra);
    for (const folder of [project.rootPath, extra])
      writeFileSync(join(folder, "chart.png"), WrittenImageLinkTests.png);
    await WrittenImageLinkTests.succeed(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, extra).toJson());
    const addresses = ["out/../chart.png", "../extra/chart.png"];
    await WrittenImageLinkTests.replyAsync(host, chat.id, addresses);

    for (const address of addresses) {
      const path = WrittenImageLinkTests.found(new WrittenImageReader().markdownImagePathIn(address, project.rootPath, [extra]));
      const read = AttachmentContent.fromJson(await WrittenImageLinkTests.succeed(host, MethodName.WrittenImageRead,
        new WrittenImageReadParams(chat.id, "reply", path).toJson()));
      Assert.areEqual(WrittenImageLinkTests.png.toString("base64"), read.data);
    }
  }

  @TestMethod
  public async refusesAnImageOutsideTheChatsFoldersWhetherByItsPathParentSegmentsOrALinkInside(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    const outside = join(dirname(project.rootPath), "outside");
    const extra = join(dirname(project.rootPath), "extra");
    const scratch = host.context.chatScratch.prepare(chat.id);
    const others = host.context.chatScratch.prepare(other.id);
    mkdirSync(outside);
    mkdirSync(extra);
    for (const folder of [outside, others, scratch])
      writeFileSync(join(folder, "secret.png"), WrittenImageLinkTests.png);
    for (const folder of [scratch, extra, project.rootPath])
      symlinkSync(outside, join(folder, "linked"), "junction");
    await WrittenImageLinkTests.succeed(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, extra).toJson());
    const paths = [join(outside, "secret.png"), join(others, "secret.png"), `${scratch}${sep}..${sep}${other.id}${sep}secret.png`,
      `${extra}${sep}..${sep}outside${sep}secret.png`, ...[scratch, extra, project.rootPath].map(t => join(t, "linked", "secret.png"))];
    await WrittenImageLinkTests.replyAsync(host, chat.id, paths);

    for (const path of [...paths, join(scratch, "secret.png")])
      Assert.areEqual(ErrorCode.NotFound, await WrittenImageLinkTests.refusalOfAsync(host, chat.id, path));
  }

  @TestMethod
  public async refusesAnImageInAScratchFolderThatIsMissingOrWasReplacedByALink(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const outside = join(dirname(project.rootPath), "outside");
    const scratch = host.context.chatScratch.pathOf(chat.id);
    mkdirSync(outside);
    writeFileSync(join(outside, "secret.png"), WrittenImageLinkTests.png);
    await WrittenImageLinkTests.replyAsync(host, chat.id, [join(scratch, "secret.png")]);

    const missing = await WrittenImageLinkTests.refusalOfAsync(host, chat.id, join(scratch, "secret.png"));
    mkdirSync(dirname(scratch), { recursive: true });
    symlinkSync(outside, scratch, "junction");
    const linked = await WrittenImageLinkTests.refusalOfAsync(host, chat.id, join(scratch, "secret.png"));

    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound].join(","), [missing, linked].join(","));
    Assert.isNull(host.context.chatScratch.findOwn(chat.id));
  }

  private static async replyAsync(host: CoreHost, chatId: string, paths: readonly string[]): Promise<void> {
    const text = paths.map(t => `![shot](<${t.replaceAll("\\", "\\\\")}>)`).join(" ");
    await host.messages.insertAsync(new Message("reply", chatId, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t")], null, "t", null, "t"));
  }

  private static async refusalOfAsync(host: CoreHost, chatId: string, path: string): Promise<string | undefined> {
    const refused = await host.dispatcher.dispatch(new Request("r", MethodName.WrittenImageRead, new WrittenImageReadParams(chatId, "reply", path).toJson()));
    return refused.info?.name;
  }

  private static async addChainAsync(host: CoreHost, chatId: string, folder: string, links: number, image: Buffer): Promise<void> {
    mkdirSync(join(folder, "real"), { recursive: true });
    writeFileSync(join(folder, "real", "search.png"), image);
    symlinkSync(folder, join(folder, "self"), "junction");
    symlinkSync(join(folder, ...Array.from({ length: links }, () => "self"), "real"), join(folder, "captures"), "junction");
    await WrittenImageLinkTests.succeed(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chatId, folder).toJson());
  }

  private static async followedAsync(read: () => Promise<unknown>): Promise<FollowedRead> {
    const native = fs.realpathSync.native;
    const names: readonly ("statSync" | "lstatSync" | "readlinkSync" | "realpathSync" | "openSync" | "existsSync")[] =
      ["statSync", "lstatSync", "readlinkSync", "realpathSync", "openSync", "existsSync"];
    const later: readonly ("stat" | "lstat" | "readlink" | "realpath" | "open")[] = ["stat", "lstat", "readlink", "realpath", "open"];
    const spies = [...names.map(t => mock.method(fs, t)), ...later.map(t => mock.method(fs.promises, t))];
    Object.defineProperty(fs.realpathSync, "native", { value: native });
    syncBuiltinESMExports();
    try {
      const result = await read();
      const pathsOf = (index: number): string[] => (spies[index]?.mock.calls ?? []).map(t => String(t.arguments[0]));
      return new FollowedRead(result, spies.flatMap((_, index) => pathsOf(index)), [...pathsOf(2), ...pathsOf(names.length + 2)]);
    }
    finally {
      for (const spy of spies)
        spy.mock.restore();
      syncBuiltinESMExports();
    }
  }

  private static found(path: string | null): string {
    Assert.isNotNull(path);
    return path;
  }

  private static async succeed(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response: Response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }
}
