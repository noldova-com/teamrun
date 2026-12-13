/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { mock } from "node:test";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AttachmentContent, ChatFolderAttachParams, DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, MethodName, Request, type Response,
  WrittenImageReader, WrittenImageReadParams } from "@noldova/teamrun.protocol";
import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class WrittenImageLinkTests {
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
    const native = fs.realpathSync.native;
    const stat = mock.method(fs, "statSync");
    const real = mock.method(fs, "realpathSync");
    const open = mock.method(fs, "openSync");
    const exists = mock.method(fs, "existsSync");
    Object.defineProperty(fs.realpathSync, "native", { value: native });
    syncBuiltinESMExports();

    const read = await WrittenImageLinkTests.succeed(host, MethodName.WrittenImageRead, new WrittenImageReadParams(chat.id, "reply", image).toJson())
      .finally(() => {
        for (const spy of [stat, real, open, exists])
          spy.mock.restore();
        syncBuiltinESMExports();
      });

    const pathsOf = (calls: readonly { arguments: readonly unknown[] }[]): readonly string[] => calls.map(t => String(t.arguments[0]));
    const followed = [...pathsOf(stat.mock.calls), ...pathsOf(real.mock.calls), ...pathsOf(open.mock.calls), ...pathsOf(exists.mock.calls)];
    Assert.areEqual(JSON.stringify(new AttachmentContent("search.png", "image/png", png.length, png.toString("base64")).toJson()),
      JSON.stringify(AttachmentContent.fromJson(read).toJson()));
    Assert.areEqual("", followed.filter(t => [outside, join(first, "captures"), join(looping, "captures"), join(looping, "round")]
      .some(u => t.startsWith(u))).join(", "));
    Assert.isTrue(followed.some(t => t.startsWith(join(second, "captures"))));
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
