/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, renameSync, rmSync } from "node:fs";
import { basename, join } from "node:path";

import { FilesNotPutBack as CheckpointFilesNotPutBack, FinishRestoreOutcome, FinishRestoreResult, FolderUsage } from "@noldova/checkpoints.protocol";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { FolderState, NotPutBackService, NotPutBackStore, WorkFolder } from "@noldova/teamrun.core";
import {
  ChatCreateParams, ChatFolderAttachParams, ChatIdParams, EventName, FilesNotPutBack, MethodName, NotPutBackDoneParams, NotPutBackList,
  type NotPutBackNotice,
  ProjectIdParams,
  Request, UnusedCheckpointsDeleteParams, UnusedCheckpointsFinishParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { HeldFolderMarks } from "../../fixtures/held-folder-marks.fixture.js";

@TestClass
export class NotPutBackServiceTests {
  private static readonly FOLDER: string = "Files not put back";
  private static readonly SECOND: string = "Files not put back 2";
  private static readonly GONE_ID: string = "0193f2c4-7a51-7d3e-9b10-5c2f8e6a4d01";

  @TestMethod
  public async listsTheFoldersOfEveryProjectUntilThePersonHasSeenThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const other = await host.openProjectAsync("beta");
    for (const path of [join(project.rootPath, NotPutBackServiceTests.FOLDER), join(project.rootPath, NotPutBackServiceTests.SECOND),
      join(other.rootPath, NotPutBackServiceTests.FOLDER)])
      mkdirSync(path);

    await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left("menu.html"), new FilesNotPutBack(NotPutBackServiceTests.SECOND, [])]);
    await host.notPutBack.keepAsync(other.id, [NotPutBackServiceTests.left("map.png")]);
    await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left("menu.html", "images/map.png")]);
    const listed = await NotPutBackServiceTests.namesAsync(host);
    const [first] = await host.notPutBack.listAsync();
    Assert.isDefined(first);
    const done = new Request("r1", MethodName.NotPutBackDone, NotPutBackServiceTests.doneOf(first).toJson());
    const responses = [await host.dispatcher.dispatch(done), await host.dispatcher.dispatch(done)];

    const left = [`${project.id} ${project.rootPath} Files not put back 2: `, `${other.id} ${other.rootPath} Files not put back: map.png`];
    Assert.areEqual([`${project.id} ${project.rootPath} Files not put back: menu.html,images/map.png`, ...left].join("; "), listed);
    Assert.areEqual("null,null", responses.map(t => JSON.stringify(t.payload)).join());
    Assert.areEqual(left.join("; "), await NotPutBackServiceTests.namesAsync(host));
    Assert.areEqual(5, host.listener.count(EventName.NotPutBackChanged));
  }

  @TestMethod
  public async namesAFolderThePersonHasSeenAgainOnlyWithAddedFilesOrWhenItIsAnotherOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const folder = join(project.rootPath, NotPutBackServiceTests.FOLDER);
    const listed: string[] = [];
    const keepAsync = async (...paths: readonly string[]): Promise<void> => {
      await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left(...paths)]);
      const notices = await host.notPutBack.listAsync();
      listed.push(notices.map(t => t.paths.join()).join("; "));
      for (const notice of notices)
        await host.notPutBack.endAsync(NotPutBackServiceTests.doneOf(notice));
    };
    mkdirSync(folder);

    await keepAsync("menu.html", "map.png");
    await keepAsync("menu.html");
    await keepAsync("menu.html", "harbour.png");
    renameSync(folder, `${folder} kept`);
    mkdirSync(folder);
    await keepAsync("menu.html");
    await keepAsync("menu.html");

    Assert.areEqual(JSON.stringify(["menu.html,map.png", "", "menu.html,harbour.png", "menu.html", ""]), JSON.stringify(listed));
  }

  @TestMethod
  public async countsDoneOnlyForWhatThePersonSaw(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const folder = join(project.rootPath, NotPutBackServiceTests.FOLDER);
    mkdirSync(folder);
    const listed: string[] = [];
    for (const paths of [["menu.html", "map.png"], ["menu.html"]]) {
      await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left("menu.html")]);
      const [shown] = await host.notPutBack.listAsync();
      Assert.isDefined(shown);
      renameSync(folder, `${folder} of ${paths.length}`);
      mkdirSync(folder);
      await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left(...paths)]);
      await host.notPutBack.endAsync(NotPutBackServiceTests.doneOf(shown));
      listed.push(await NotPutBackServiceTests.keptAsync(host, project.id));
    }

    Assert.areEqual(JSON.stringify(["menu.html,map.png", "menu.html"]), JSON.stringify(listed));
  }

  @TestMethod
  public async countsALaterNamingAsTheNewerOneWithinOneMillisecondAndAfterTheClockIsSetBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const moment = Date.UTC(2026, 11, 25);
    const versions: string[] = [];
    for (const time of [...Array.from({ length: 12 }, () => moment), moment - 3_600_000, moment - 7_200_000]) {
      await new NotPutBackStore(host.context, () => time).keepAsync(project.id, [NotPutBackServiceTests.left("menu.html")], []);
      versions.push(...(await host.context.notPutBack.listAsync()).map(t => t.version));
    }

    Assert.areEqual(14, new Set(versions).size);
    Assert.areEqual([...versions].sort().join(), versions.join());
  }

  @TestMethod
  public async endsNoNamingThatCameAfterTheShownOneWentAndTheClockWasSetBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(join(project.rootPath, NotPutBackServiceTests.FOLDER));
    const moment = Date.UTC(2026, 11, 25);
    await new NotPutBackStore(host.context, () => moment).keepAsync(project.id, [NotPutBackServiceTests.left("menu.html")], []);
    const [shown] = await host.notPutBack.listAsync();
    Assert.isDefined(shown);
    await host.context.notPutBack.removeAsync(project.id, [NotPutBackServiceTests.FOLDER]);
    await new NotPutBackStore(host.context, () => moment - 3_600_000).keepAsync(project.id, [NotPutBackServiceTests.left("map.png")], []);

    await host.notPutBack.endAsync(NotPutBackServiceTests.doneOf(shown));

    Assert.areEqual("map.png", await NotPutBackServiceTests.keptAsync(host, project.id));
  }

  @TestMethod
  public async leavesAFolderSeenWhenDoneComesWhileItStillReadsTheMarks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const held = new HeldFolderMarks();
    const service = new NotPutBackService(host.context, host.chats, host.projects, host.events, held.marks);
    const named = [NotPutBackServiceTests.left("menu.html"), new FilesNotPutBack(NotPutBackServiceTests.SECOND, ["map.png"])];
    await service.keepAsync(project.id, named);
    const [seen, open] = await service.listAsync();
    Assert.isDefined(seen);
    Assert.isDefined(open);
    await service.endAsync(NotPutBackServiceTests.doneOf(seen));
    const changes = host.listener.count(EventName.NotPutBackChanged);
    held.hold();

    const keeping = service.keepAsync(project.id, named);
    await held.untilAskedAsync();
    await service.endAsync(NotPutBackServiceTests.doneOf(open));
    held.release();
    await keeping;

    Assert.areEqual("", await NotPutBackServiceTests.keptAsync(host, project.id));
    Assert.areEqual(changes + 1, host.listener.count(EventName.NotPutBackChanged));
  }

  @TestMethod
  public async doesntWaitForAFolderThatAnswersLateAndTellsOnceThatItIsGoneOrBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const held = new HeldFolderMarks();
    const service = new NotPutBackService(host.context, host.chats, host.projects, host.events, held.marks);
    await service.keepAsync(project.id, [NotPutBackServiceTests.left("menu.html")]);
    const listLateAsync = async (isThere: boolean): Promise<number> => {
      held.hold();
      const listing = service.listAsync();
      await held.untilAskedAsync();
      held.timer.advance(20);
      const { length } = await listing;
      const changed = host.listener.count(EventName.NotPutBackChanged);
      held.release(isThere);
      await held.untilReadAsync();
      return length * 10 + host.listener.count(EventName.NotPutBackChanged) - changed;
    };

    const listed = [await listLateAsync(true), await listLateAsync(false), await listLateAsync(false), await listLateAsync(true), await listLateAsync(true)];

    Assert.areEqual("10,11,0,1,10", listed.join());
  }

  @TestMethod
  public async listsTheFolderOfAChatsOwnOrAttachedFolderWhileItIsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const own = await host.chats.createAsync(new ChatCreateParams(null, null));
    const attached = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = join(host.directory.path, "trail-site");
    mkdirSync(join(site, NotPutBackServiceTests.FOLDER), { recursive: true });
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(attached.id, site), async () => FolderState.Present);
    mkdirSync(join(host.context.chatFolders.prepare(own.id), NotPutBackServiceTests.FOLDER));

    for (const identity of [own.id, WorkFolder.attached(site).id, NotPutBackServiceTests.GONE_ID, "git-discarded"])
      await host.notPutBack.keepAsync(identity, [NotPutBackServiceTests.left("menu.html")]);
    const there = await NotPutBackServiceTests.namesAsync(host);
    rmSync(join(site, NotPutBackServiceTests.FOLDER), { recursive: true });

    const ofOwn = `${own.id} ${host.context.chatFolders.pathOf(own.id)} Files not put back: menu.html`;
    Assert.areEqual(`${ofOwn}; ${WorkFolder.attached(site).id} ${site} Files not put back: menu.html`, there);
    Assert.areEqual(ofOwn, await NotPutBackServiceTests.namesAsync(host));
    Assert.areEqual("", await NotPutBackServiceTests.keptAsync(host, "git-discarded"));
    Assert.areEqual(3, host.listener.count(EventName.NotPutBackChanged));
  }

  @TestMethod
  public async namesAFolderOnceThatIsAProjectAndAChatsFolderByItsNewestNamingAndEndsBoth(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, project.rootPath), async () => FolderState.Present);
    const attached = WorkFolder.attached(project.rootPath).id;
    const folder = join(project.rootPath, NotPutBackServiceTests.FOLDER);
    const held = new HeldFolderMarks();
    const service = new NotPutBackService(host.context, host.chats, host.projects, host.events, held.marks);
    const listed: string[] = [];
    for (const older of [project.id, attached]) {
      const newer = older === attached ? project.id : attached;
      mkdirSync(folder);
      await host.notPutBack.keepAsync(older, [NotPutBackServiceTests.left("menu.html"), new FilesNotPutBack(NotPutBackServiceTests.SECOND, ["harbour.png"])]);
      rmSync(folder, { recursive: true });
      mkdirSync(folder);
      await host.notPutBack.keepAsync(newer, [NotPutBackServiceTests.left("map.png")]);
      const [shown, ...others] = await host.notPutBack.listAsync();
      Assert.isDefined(shown);
      listed.push([shown, ...others].map(t => `${t.identity === newer ? "newer" : "older"} ${t.paths.join()}`).join("; "));
      held.hold();
      await service.endAsync(NotPutBackServiceTests.doneOf(shown));
      held.release();
      listed.push(`${await NotPutBackServiceTests.keptAsync(host, older)} left`);
      await host.context.notPutBack.removeAsync(older, [NotPutBackServiceTests.SECOND]);
      rmSync(folder, { recursive: true });
    }

    Assert.areEqual("newer map.png|harbour.png left|newer map.png|harbour.png left", listed.join("|"));
  }

  @TestMethod
  public async addsTheFilesLeftInTheRestoredFolderUntilThePersonHasSeenThemAndNamesThemAgainAfterAnotherRestore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const keepAsync = async (...paths: readonly string[]): Promise<void> =>
      await host.notPutBack.keepAsync(project.id, [new FilesNotPutBack(".", paths)]);

    await keepAsync("menu.html");
    await keepAsync("map.png", "menu.html");
    const [notice, ...others] = await host.notPutBack.listAsync();
    Assert.isDefined(notice);
    await keepAsync("harbour.png");
    await host.notPutBack.endAsync(NotPutBackServiceTests.doneOf(notice));
    const added = await NotPutBackServiceTests.keptAsync(host, project.id);
    const [all] = await host.notPutBack.listAsync();
    Assert.isDefined(all);
    await host.notPutBack.endAsync(NotPutBackServiceTests.doneOf(all));
    const seen = await NotPutBackServiceTests.keptAsync(host, project.id);
    await keepAsync("menu.html");

    Assert.areEqual(JSON.stringify([project.rootPath, ["menu.html", "map.png"], 0]), JSON.stringify([notice.path, notice.paths, others.length]));
    Assert.areEqual(JSON.stringify(["menu.html,map.png,harbour.png", "", "menu.html"]),
      JSON.stringify([added, seen, await NotPutBackServiceTests.keptAsync(host, project.id)]));
  }

  @TestMethod
  public async keepsTheFilesEachIdentityOfAFolderLeftInIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, project.rootPath), async () => FolderState.Present);
    await host.notPutBack.keepAsync(project.id, [new FilesNotPutBack(".", ["menu.html"])]);
    await host.notPutBack.keepAsync(WorkFolder.attached(project.rootPath).id, [new FilesNotPutBack(".", ["map.png"])]);

    const listed = (await host.notPutBack.listAsync()).map(t => t.paths.join());
    const newer = (await host.notPutBack.listAsync()).find(t => t.paths.includes("map.png"));
    Assert.isDefined(newer);
    await host.notPutBack.endAsync(NotPutBackServiceTests.doneOf(newer));

    Assert.areEqual("menu.html; map.png", listed.join("; "));
    Assert.areEqual("menu.html", (await host.notPutBack.listAsync()).map(t => t.paths.join()).join("; "));
  }

  @TestMethod
  @TestData(true, "menu.html", "map.png")
  @TestData(true, "map.png", "menu.html")
  @TestData(false, "menu.html", "map.png")
  @TestData(false, "map.png", "menu.html")
  public async keepsAProjectsNoticeApartFromTheFilesLeftInItsFolderByAChatThatWorksThere(isProjectFirst: boolean, ended: string, left: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const folder = join(project.rootPath, NotPutBackServiceTests.FOLDER);
    mkdirSync(folder);
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, folder), async () => FolderState.Present);
    const keepProjectsAsync = async (): Promise<void> => await host.notPutBack.keepAsync(project.id, [NotPutBackServiceTests.left("menu.html")]);

    if (isProjectFirst)
      await keepProjectsAsync();
    await host.notPutBack.keepAsync(WorkFolder.attached(folder).id, [new FilesNotPutBack(".", ["map.png"])]);
    if (!isProjectFirst)
      await keepProjectsAsync();
    const listed = await host.notPutBack.listAsync();
    const notice = listed.find(t => t.paths.includes(ended));
    Assert.isDefined(notice);
    await host.notPutBack.endAsync(NotPutBackServiceTests.doneOf(notice));

    Assert.areEqual("map.png,menu.html", listed.flatMap(t => t.paths).toSorted().join());
    Assert.areEqual(left, (await host.notPutBack.listAsync()).flatMap(t => t.paths).join());
  }

  @TestMethod
  public async forgetsTheFolderWithItsChatItsProjectOrOnceUnusedCheckpointsNamedIt(): Promise<void> {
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
    await host.notPutBack.keepAsync(NotPutBackServiceTests.GONE_ID, [new FilesNotPutBack(NotPutBackServiceTests.SECOND, ["map.png"])]);
    const named = [new CheckpointFilesNotPutBack(NotPutBackServiceTests.FOLDER, ["menu.html"])];
    host.checkpoints.finished = new FinishRestoreResult(FinishRestoreOutcome.HeldUp, ["menu.html"], []);
    host.checkpoints.notPutBack = named;

    await host.unusedFiles.finishCheckpointsAsync(new UnusedCheckpointsFinishParams(NotPutBackServiceTests.GONE_ID));
    const heldUp = await NotPutBackServiceTests.keptAsync(host, NotPutBackServiceTests.GONE_ID);
    host.checkpoints.finished = new FinishRestoreResult(FinishRestoreOutcome.Restored, [], named);
    await host.unusedFiles.finishCheckpointsAsync(new UnusedCheckpointsFinishParams(NotPutBackServiceTests.GONE_ID));
    const finished = await NotPutBackServiceTests.keptAsync(host, NotPutBackServiceTests.GONE_ID);
    await keepAsync();
    await host.unusedFiles.deleteCheckpointsAsync(new UnusedCheckpointsDeleteParams(NotPutBackServiceTests.GONE_ID, true));
    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.projects.forgetAsync(new ProjectIdParams(project.id));
    const left = await Promise.all(ids.map(async t => await NotPutBackServiceTests.keptAsync(host, t)));

    Assert.areEqual(JSON.stringify(["menu.html; map.png", "map.png"]), JSON.stringify([heldUp, finished]));
    Assert.areEqual(JSON.stringify(["", "", "map.png"]), JSON.stringify(left));
  }

  private static left(...paths: readonly string[]): FilesNotPutBack {
    return new FilesNotPutBack(NotPutBackServiceTests.FOLDER, paths);
  }

  private static doneOf({ identity, folder, path, version, mark }: NotPutBackNotice): NotPutBackDoneParams {
    return new NotPutBackDoneParams(identity, folder, path, version, mark);
  }

  private static async keptAsync(host: CoreHost, identity: string): Promise<string> {
    return (await host.context.notPutBack.listAsync()).filter(t => t.identity === identity).map(t => t.files.paths.join()).join("; ");
  }

  private static async namesAsync(host: CoreHost): Promise<string> {
    const response = await host.dispatcher.dispatch(new Request("r1", MethodName.NotPutBackList, null));
    return NotPutBackList.fromJson(response.payload).notices.map(t => `${t.identity} ${t.rootPath} ${basename(t.path)}: ${t.paths.join()}`).join("; ");
  }
}
