/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import { FolderUsage } from "@noldova/checkpoints.protocol";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FolderState, WorkFolder } from "@noldova/teamrun.core";
import {
  type Chat, ChatCreateParams, ChatFolderAttachParams, ChatIdParams, EventName, FilesNotPutBack, MethodName, NotPutBackDoneParams, NotPutBackList,
  ProjectIdParams,
  Request, UnusedCheckpointsDeleteParams, UnusedCheckpointsFinishParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class NotPutBackServiceTests {
  private static readonly FOLDER: string = "Files not put back";
  private static readonly GONE_ID: string = "0193f2c4-7a51-7d3e-9b10-5c2f8e6a4d01";

  @TestMethod
  public async namesTheFolderInEveryChatOfItsProjectUntilThePersonHasSeenIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    mkdirSync(join(project.rootPath, NotPutBackServiceTests.FOLDER));
    mkdirSync(join(project.rootPath, "Files not put back 2"));

    await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left("menu.html"), new FilesNotPutBack("Files not put back 2", [])]);
    await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left("menu.html", "images/map.png")]);
    const listed = [await NotPutBackServiceTests.namesAsync(host, first), await NotPutBackServiceTests.namesAsync(host, second),
      await NotPutBackServiceTests.namesAsync(host, other)];
    const done = new Request("r1", MethodName.NotPutBackDone,
      new NotPutBackDoneParams(project.id, NotPutBackServiceTests.FOLDER, join(project.rootPath, NotPutBackServiceTests.FOLDER)).toJson());
    const responses = [await host.dispatcher.dispatch(done), await host.dispatcher.dispatch(done)];

    const both = `${project.id} ${project.rootPath} Files not put back: menu.html,images/map.png; ${project.id} ${project.rootPath} Files not put back 2: `;
    Assert.areEqual(JSON.stringify([both, both, ""]), JSON.stringify(listed));
    Assert.areEqual("null,null", responses.map(t => JSON.stringify(t.payload)).join());
    Assert.areEqual(`${project.id} ${project.rootPath} Files not put back 2: `, await NotPutBackServiceTests.namesAsync(host, first));
    Assert.areEqual(4, host.listener.count(EventName.NotPutBackChanged));
  }

  @TestMethod
  public async namesAFolderThePersonHasSeenAgainOnlyWithAddedFilesOrWhenItIsAnotherOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const folder = join(project.rootPath, NotPutBackServiceTests.FOLDER);
    const listed: string[] = [];
    const keepAsync = async (...paths: readonly string[]): Promise<void> => {
      await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left(...paths)]);
      listed.push((await host.notPutBack.listAsync(new ChatIdParams(chat.id))).map(t => t.paths.join()).join("; "));
      await host.notPutBack.endAsync(new NotPutBackDoneParams(project.id, NotPutBackServiceTests.FOLDER, folder));
    };
    mkdirSync(folder);

    await keepAsync("menu.html", "map.png");
    await keepAsync("menu.html");
    await keepAsync("menu.html", "harbour.png");
    renameSync(folder, `${folder} kept`);
    mkdirSync(folder);
    await keepAsync("menu.html");
    rmSync(folder, { recursive: true });
    await host.notPutBack.endAsync(new NotPutBackDoneParams(project.id, NotPutBackServiceTests.FOLDER, folder));
    mkdirSync(folder);
    await keepAsync("menu.html");

    Assert.areEqual(JSON.stringify(["menu.html,map.png", "", "menu.html,harbour.png", "menu.html", "menu.html"]), JSON.stringify(listed));
  }

  @TestMethod
  public async namesTheFolderOfAChatsOwnOrAttachedFolderWhileItIsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const own = await host.chats.createAsync(new ChatCreateParams(null, null));
    const attached = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = join(host.directory.path, "trail-site");
    mkdirSync(join(site, NotPutBackServiceTests.FOLDER), { recursive: true });
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(attached.id, site), async () => FolderState.Present);
    mkdirSync(join(host.context.chatFolders.prepare(own.id), NotPutBackServiceTests.FOLDER));

    for (const identity of [own.id, WorkFolder.attached(site).id, "git-discarded"])
      await host.notPutBack.keepAsync(identity, [NotPutBackServiceTests.left("menu.html")]);
    const there = [await NotPutBackServiceTests.namesAsync(host, own), await NotPutBackServiceTests.namesAsync(host, attached)];
    rmSync(join(site, NotPutBackServiceTests.FOLDER), { recursive: true });

    Assert.areEqual(JSON.stringify([`${own.id} ${host.context.chatFolders.pathOf(own.id)} Files not put back: menu.html`,
      `${WorkFolder.attached(site).id} ${site} Files not put back: menu.html`]), JSON.stringify(there));
    Assert.areEqual("", await NotPutBackServiceTests.namesAsync(host, attached));
    Assert.areEqual(0, (await host.context.notPutBack.listAsync("git-discarded")).length);
    Assert.areEqual(2, host.listener.count(EventName.NotPutBackChanged));
  }

  @TestMethod
  public async forgetsTheFolderWithItsChatItsProjectOrItsUnusedCheckpoints(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const ids = [project.id, chat.id, NotPutBackServiceTests.GONE_ID];
    const keepAsync = async (): Promise<void> => {
      for (const identity of ids)
        await host.notPutBack.keepAsync(identity, [NotPutBackServiceTests.left("menu.html")]);
    };
    await keepAsync();
    host.checkpoints.stored.push(new FolderUsage(NotPutBackServiceTests.GONE_ID, join(host.directory.path, "gone"), 300, true));

    await host.unusedFiles.finishCheckpointsAsync(new UnusedCheckpointsFinishParams(NotPutBackServiceTests.GONE_ID));
    const finished = (await host.context.notPutBack.listAsync(NotPutBackServiceTests.GONE_ID)).length;
    await keepAsync();
    await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(NotPutBackServiceTests.GONE_ID));
    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.projects.forgetAsync(new ProjectIdParams(project.id));
    const left = await Promise.all(ids.map(async t => (await host.context.notPutBack.listAsync(t)).length));

    Assert.areEqual(0, finished);
    Assert.areEqual("0,0,0", left.join());
    Assert.areEqual("", await NotPutBackServiceTests.namesAsync(host, chat));
  }

  private static left(...paths: readonly string[]): FilesNotPutBack {
    return new FilesNotPutBack(NotPutBackServiceTests.FOLDER, paths);
  }

  private static async namesAsync(host: CoreHost, chat: Chat): Promise<string> {
    const response = await host.dispatcher.dispatch(new Request("r1", MethodName.NotPutBackList, new ChatIdParams(chat.id).toJson()));
    return NotPutBackList.fromJson(response.payload).notices.map(t => `${t.identity} ${dirname(t.path)} ${basename(t.path)}: ${t.paths.join()}`).join("; ");
  }
}
