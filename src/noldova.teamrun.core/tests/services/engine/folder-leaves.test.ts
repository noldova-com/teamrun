/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { JsonReader } from "@noldova/context.json";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { ChangeEntity, ChatEngine, FolderState, Resources, WorkFolder } from "@noldova/teamrun.core";
import {
  ChatCreateParams,
  ChatDeleteParams,
  ChatFolderAttachParams,
  ChatIdParams,
  ChatMoveParams,
  ChatRenameParams,
  ErrorCode,
  Message,
  MessageAuthor,
  MessageStatus,
  MethodName,
  Request,
  type Response
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class FolderLeavesTests {
  @TestMethod
  public async releasesAProjectsFolderOnceItsLastChatIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);

    await FolderLeavesTests.succeedAsync(host, MethodName.ChatDelete, new ChatDeleteParams(first.id).toJson());
    const kept = host.checkpoints.releases.length;
    await FolderLeavesTests.succeedAsync(host, MethodName.ChatDelete, new ChatDeleteParams(second.id).toJson());

    Assert.areEqual(`0 ${project.id}`, `${kept} ${FolderLeavesTests.released(host)}`);
  }

  @TestMethod
  public async releasesTheFolderAChatMovesAwayFromOnlyWhenNoOtherChatWorksInIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const alpha = await host.openProjectAsync("alpha");
    const beta = await host.openProjectAsync("beta");
    const moved = await host.createChatAsync(alpha);
    const staying = await host.createChatAsync(beta);

    await FolderLeavesTests.succeedAsync(host, MethodName.ChatMove, new ChatMoveParams(moved.id, beta.id).toJson());
    await FolderLeavesTests.succeedAsync(host, MethodName.ChatMove, new ChatMoveParams(staying.id, alpha.id).toJson());

    Assert.areEqual(alpha.id, FolderLeavesTests.released(host));
  }

  @TestMethod
  public async releasesEachOwnFolderAChatAttachesAwayFromAndAnAttachedFolderOnceItsLastChatDetachesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await host.chats.createAsync(new ChatCreateParams(null, null));
    const second = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = join(host.directory.path, "site");
    mkdirSync(site);
    await FolderLeavesTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(first.id, site).toJson());
    await FolderLeavesTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(second.id, site).toJson());
    const attached = FolderLeavesTests.released(host);
    host.checkpoints.releases.length = 0;

    await FolderLeavesTests.succeedAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(first.id, site).toJson());
    const kept = host.checkpoints.releases.length;
    await FolderLeavesTests.succeedAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(second.id, site).toJson());

    Assert.areEqual(`${first.id},${second.id} 0 ${WorkFolder.attached(site).id} ${site}`,
      `${attached} ${kept} ${FolderLeavesTests.released(host)} ${host.checkpoints.releases[0]?.folder.path}`);
  }

  @TestMethod
  public async releasesTheFolderEachAttachLeavesOnceTwoAttachesWaitedForTheSameRewind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folders = ["first", "second", "third"].map(t => FolderLeavesTests.folder(host, t));
    const first = folders[0] ?? String.empty;
    await FolderLeavesTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, first).toJson());
    host.checkpoints.releases.length = 0;
    const activity = host.context.projectActivity;
    const rewind = activity.enter(first);
    const original = activity.whenReleasedAsync.bind(activity);
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      ChangeSignal.notify();
      return original();
    });
    let answers: readonly Response[];
    try {
      const attaching = folders.slice(1).map(t => host.dispatcher.dispatch(new Request("r", MethodName.ChatFolderAttach,
        JsonReader.toJsonValue(new ChatFolderAttachParams(chat.id, t).toJson()))));
      await host.until("both waits for the rewind", () => waits.mock.callCount() >= 2);
      activity.leave(rewind);
      answers = await Promise.all(attaching);
    }
    finally {
      activity.leave(rewind);
      waits.mock.restore();
    }
    await host.engine.waitForIdle();
    const kept = String((await host.chats.findAsync(chat.id))?.attachedFolder);

    Assert.areEqual("false,false true", `${answers.map(t => t.hasErrors).join(",")} ${folders.slice(1).includes(kept)}`);
    Assert.areEqual(folders.filter(t => t !== kept).map(t => WorkFolder.attached(t).id).sort().join(","),
      host.checkpoints.releases.map(t => t.folder.identity).sort().join(","));
  }

  @TestMethod
  public async releasesTheAttachedFolderOnceTwoDetachesWaitedForTheSameRewind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = FolderLeavesTests.folder(host, "site");
    await FolderLeavesTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, site).toJson());
    host.checkpoints.releases.length = 0;
    const activity = host.context.projectActivity;
    const rewind = activity.enter(site);
    const original = activity.whenReleasedAsync.bind(activity);
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      ChangeSignal.notify();
      return original();
    });
    let answers: readonly Response[];
    try {
      const detaching = [1, 2].map(() => host.dispatcher.dispatch(new Request("r", MethodName.ChatFolderDetach,
        JsonReader.toJsonValue(new ChatFolderAttachParams(chat.id, site).toJson()))));
      await host.until("both waits for the rewind", () => waits.mock.callCount() >= 2);
      activity.leave(rewind);
      answers = await Promise.all(detaching);
    }
    finally {
      activity.leave(rewind);
      waits.mock.restore();
    }
    await host.engine.waitForIdle();

    Assert.areEqual(`false,false ${WorkFolder.attached(site).id}`, `${answers.map(t => t.hasErrors).join(",")} ${FolderLeavesTests.released(host)}`);
  }

  @TestMethod
  public async leavesTheFolderTheCommittedDetachFoundWhenTheChatWentElsewhereAndBackMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const [first, second] = ["first", "second"].map(t => FolderLeavesTests.folder(host, t));
    const check = (path: string): Promise<FolderState> => host.projects.checkFolderAsync(path, null);
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, String(first)), check);
    const left: string[] = [];
    const given: SqlTransaction[] = [];
    const feed = host.context.database.changeFeed;
    const appends = mock.method(feed, "appendAsync");
    let detached: string | null;
    try {
      detached = (await host.chats.detachFolderAsync(new ChatFolderAttachParams(chat.id, String(first)), async () => {
        await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, String(second)), check);
        await host.chats.renameAsync(new ChatRenameParams(chat.id, "Back again"));
        await host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, String(first)), check);
      }, async (t, transaction) => {
        left.push(`${t.attachedFolder} ${t.title}`);
        given.push(transaction);
        await Promise.resolve();
      })).attachedFolder;
    }
    finally {
      appends.mock.restore();
    }
    const written = appends.mock.calls.filter(t => t.arguments[0] === ChangeEntity.Chat && t.arguments[1] === chat.id).at(-1)?.arguments[4];

    Assert.areEqual(`${first} Back again null true`, `${left.join(",")} ${detached} ${given.length === 1 && given[0] === written}`);
  }

  @TestMethod
  public async releasesNothingWhenTheDeleteIsRefusedAfterTheLeavingCall(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    await host.messages.insertAsync(new Message("open", chat.id, 0, MessageAuthor.User, null, MessageStatus.Running, [], null, "t", null, null));
    const left: string[] = [];

    const failure = await Assert.throwsAsync(() => host.engine.leaveFolderAsync(chat.id, leavingAsync =>
      host.chats.deleteAsync(new ChatIdParams(chat.id), undefined, null, async (t, transaction) => {
        left.push(t.id);
        await leavingAsync(t, transaction);
      })), ServiceException);
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.Conflict} ${chat.id} 0 true`,
      `${failure.info.name} ${left.join(",")} ${host.checkpoints.releases.length} ${!Object.isNull(await host.chats.findAsync(chat.id))}`);
  }

  @TestMethod
  public async releasesNothingWhenTheChangeFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);

    const error = await Assert.throwsAsync(() => host.engine.leaveFolderAsync(chat.id, async leavingAsync => {
      await host.context.database.connection.runInTransactionAsync(t => leavingAsync(chat, t));
      throw new RangeError("Refused.");
    }), RangeError);

    Assert.areEqual("Refused. 0", `${error.message} ${host.checkpoints.releases.length}`);
  }

  @TestMethod
  public async releasesNothingForAChangeThatNeverLeaves(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const changed = await host.engine.leaveFolderAsync("missing", () => Promise.resolve(7));

    Assert.areEqual("7 0", `${changed} ${host.checkpoints.releases.length}`);
  }

  @TestMethod
  public async logsARefusedReleaseAndStillDeletesTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    host.checkpoints.releaseError = new RangeError("The module stopped.");

    await FolderLeavesTests.succeedAsync(host, MethodName.ChatDelete, new ChatDeleteParams(chat.id).toJson());

    Assert.areEqual(Resources.formatFolderNotReleased(project.id, "RangeError"), host.log.lines.join("\n"));
    Assert.isNull(await host.chats.findAsync(chat.id));
  }

  @TestMethod
  public async answersADeleteBeforeItsReleaseAndReleasesWhenTheModuleTakesItLaterThanTenSeconds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const { promise: turn, resolve: takeTurn } = Promise.withResolvers<void>();
    host.checkpoints.releaseGate = turn;

    const response = await host.dispatcher.dispatch(new Request("r", MethodName.ChatDelete, JsonReader.toJsonValue(new ChatDeleteParams(chat.id).toJson())));
    await host.until("the release", () => host.checkpoints.releases.length === 1);
    const answered = host.checkpoints.releasesAnswered;
    host.timer.advance(Resources.checkpointDeleteDeadline * 2);
    takeTurn();
    await host.engine.waitForIdle();

    const released = `${host.checkpoints.releasesAnswered} ${FolderLeavesTests.released(host)} ${host.checkpoints.signals.at(-1)?.aborted ?? false}`;
    Assert.areEqual(`false 0 1 ${project.id} false`, `${response.hasErrors} ${answered} ${released}`);
    Assert.areEqual("", host.log.lines.join("\n"));
  }

  @TestMethod
  public async abortsAReleaseStillWaitingAtShutdownWithoutLoggingIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    host.checkpoints.holds = "release";
    await FolderLeavesTests.answerAsync(host, MethodName.ChatDelete, new ChatDeleteParams(chat.id).toJson());
    await host.until("the release", () => host.checkpoints.releases.length === 1);

    await host.engine.shutdown();

    Assert.areEqual("true", `${host.checkpoints.signals.at(-1)?.aborted}`);
    Assert.areEqual("", host.log.lines.join("\n"));
  }

  @TestMethod
  public async leavesAFolderWithoutAReleaseWhenTheEngineHasNoCheckpoints(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates,
      host.registry, host.events, host.attachments, undefined, host.log);

    const changed = await engine.leaveFolderAsync(chat.id, async leavingAsync => {
      await host.context.database.connection.runInTransactionAsync(t => leavingAsync(chat, t));
      return "changed";
    });

    Assert.areEqual("changed 0", `${changed} ${host.checkpoints.releases.length}`);
  }

  private static folder(host: CoreHost, name: string): string {
    const path = join(host.directory.path, name);
    mkdirSync(path);
    return path;
  }

  private static released(host: CoreHost): string {
    return host.checkpoints.releases.map(t => t.folder.identity).join(",");
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const answer = await FolderLeavesTests.answerAsync(host, method, payload);
    await host.engine.waitForIdle();
    return answer;
  }

  private static async answerAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response: Response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }
}
