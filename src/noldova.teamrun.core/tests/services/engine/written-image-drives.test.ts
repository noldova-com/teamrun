/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { mkdirSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { mock } from "node:test";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import { AttachmentContent, type Chat, ChatFolderAttachParams, DetailKind, ErrorCode, Message, MessageAuthor, MessageDetail, MessageStatus, MethodName, Request,
  type Response, WrittenImageReadParams } from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class WrittenImageDriveTests {
  private static readonly png: Buffer = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);

  @TestMethod
  public async refusesPicturesOnADriveThatDoesNotAnswerAfterOneWaitWhileOtherRequestsAndFoldersGoOnAndReadsThemOnceItAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const extra = join(dirname(project.rootPath), "extra");
    mkdirSync(extra);
    const [first, second, far] = [join(project.rootPath, "first.png"), join(project.rootPath, "second.png"), join(extra, "far.png")];
    for (const path of [first, second, far])
      writeFileSync(path, WrittenImageDriveTests.png);
    await host.chats.addFolderAsync(new ChatFolderAttachParams(chat.id, extra), t => host.projects.checkFolderAsync(t, null));
    await WrittenImageDriveTests.replyAsync(host, chat, [first, second, far]);
    const drive = Promise.withResolvers<void>();
    const asked: string[] = [];
    const restore = WrittenImageDriveTests.holdDrive(project.rootPath, drive.promise, asked);
    try {
      const opening = WrittenImageDriveTests.requestAsync(host, chat, MethodName.WrittenImageRead, first);
      while (asked.length === 0)
        await ChangeSignal.next();
      const message = await host.messages.findAsync("reply");
      host.timer.advance(1_000);
      const atFirst = await opening;
      const [atSecond, atFar] = await Promise.all([second, far].map(t => WrittenImageDriveTests.requestAsync(host, chat, MethodName.WrittenImageRead, t)));
      const shared = await WrittenImageDriveTests.requestAsync(host, chat, MethodName.WrittenImageShare, first);

      Assert.areEqual("reply", message?.id);
      Assert.areEqual([ErrorCode.Unavailable, ErrorCode.Unavailable, ErrorCode.Unavailable].join(), [atFirst, atSecond, shared].map(t => t?.info?.name).join());
      Assert.areEqual(Resources.formatWrittenImageUnanswered(first), atFirst.info?.message);
      Assert.areEqual(JSON.stringify([first]), JSON.stringify(atFirst.info?.arguments));
      Assert.areEqual(WrittenImageDriveTests.png.toString("base64"), AttachmentContent.fromJson(atFar?.payload).data);
      Assert.areEqual(project.rootPath, asked.join());
      drive.resolve();
      let again = await WrittenImageDriveTests.requestAsync(host, chat, MethodName.WrittenImageRead, second);
      while (again.info?.name === ErrorCode.Unavailable)
        again = await WrittenImageDriveTests.requestAsync(host, chat, MethodName.WrittenImageRead, second);
      Assert.areEqual(WrittenImageDriveTests.png.toString("base64"), AttachmentContent.fromJson(again.payload).data);
    }
    finally {
      drive.resolve();
      restore();
    }
  }

  @TestMethod
  public async stopsWithTheRuntimeWhileAPicturesDriveDoesNotAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const path = join(project.rootPath, "first.png");
    writeFileSync(path, WrittenImageDriveTests.png);
    await WrittenImageDriveTests.replyAsync(host, chat, [path]);
    const drive = Promise.withResolvers<void>();
    const asked: string[] = [];
    const restore = WrittenImageDriveTests.holdDrive(project.rootPath, drive.promise, asked);
    try {
      const opening = WrittenImageDriveTests.requestAsync(host, chat, MethodName.WrittenImageRead, path);
      while (asked.length === 0)
        await ChangeSignal.next();

      await host.engine.shutdown();

      Assert.areEqual(ErrorCode.Unavailable, (await opening).info?.name);
    }
    finally {
      drive.resolve();
      restore();
    }
  }

  private static holdDrive(folder: string, answer: Promise<void>, asked: string[]): () => void {
    const original = fs.promises.realpath;
    const held = mock.method(fs.promises, "realpath", async (path: string) => {
      if (path.startsWith(folder)) {
        asked.push(path);
        ChangeSignal.notify();
        await answer;
      }
      return await original(path);
    });
    syncBuiltinESMExports();
    return () => {
      held.mock.restore();
      syncBuiltinESMExports();
    };
  }

  private static async replyAsync(host: CoreHost, chat: Chat, paths: readonly string[]): Promise<void> {
    const text = paths.map(t => `![shot](<${t.replaceAll("\\", "\\\\")}>)`).join(" ");
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t")], null, "t", null, "t"));
  }

  private static requestAsync(host: CoreHost, chat: Chat, method: MethodName, path: string): Promise<Response> {
    return host.dispatcher.dispatch(new Request("r", method, new WrittenImageReadParams(chat.id, "reply", path).toJson()));
  }
}
