/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { type CopyOptions, existsSync, mkdirSync, type PathLike, readdirSync, readFileSync, rmSync, type RmOptions, statSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { mock } from "node:test";

import { ChangeOperation, DataException } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChangeEntity, ProjectActivity, Resources } from "@noldova/teamrun.core";
import { ChatFindParams, ChatMemberModeParams, ChatMemberSettings, ChatMemberSettingsParams, ChatPlanFirstParams, ChatMemberParams, ChatPosition, Harness, ObservedSettings, Provenance, ReadingPositionSaveParams, RunOutput,
  TeammateCreateParams, TeammateIdParams, TeammateUpdateParams, type MessageSearchHit, CreatedPullRequest } from "@noldova/teamrun.protocol";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  AttachedFolderState,
  AttachmentInput,
  ChatFolderAttachParams,
  Chat,
  ChatCreateParams,
  ChatIdParams,
  ChatListParams,
  ChatListPart,
  ChatListPartParams,
  ChatMoveParams,
  ChatPlace,
  ChatRenameParams,
  ChatResponder,
  ChatResponderParams,
  ChatRewindParams,
  ChatSearchHit,
  ChatSearchParams,
  DetailKind,
  DraftDiscardParams,
  DraftSaveParams,
  ErrorCode,
  EventName,
  ForkedSession,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageIdParams,
  MessageListParams,
  MessageSender,
  MessageSendParams,
  MessageStatus,
  MethodName,
  OrganizationChat,
  OrganizationCreateParams,
  OrganizationParent,
  ProjectIdParams,
  Request,
  RequestedSettings
} from "@noldova/teamrun.protocol";

import { BusyFileError } from "../../fixtures/busy-file-error.fixture.js";
import { CodedError } from "../../fixtures/coded-error.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { EarlierOrganizationChat } from "../../fixtures/earlier-organization-chat.fixture.js";
import { HandoverSummaryRow } from "../../fixtures/handover-summary-row.fixture.js";
import { HeldCopy } from "../../fixtures/held-copy.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ChatsServiceTests {
  private static readonly DELETED_MARK: string = "deleted-chat-494 ";
  private static readonly LARGE_TEXT: string = ChatsServiceTests.DELETED_MARK.repeat(6_000);

  @TestMethod
  public async deletingAChatLeavesNoneOfItsTextInTheSearchIndexOrTheChangeFeedAndShrinksTheFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, ChatsServiceTests.LARGE_TEXT, null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    await host.context.database.connection.runInTransactionAsync(t => host.context.oweReclaimAsync(t));
    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();
    const file = join(host.directory.path, Resources.databaseFileName);
    const before = statSync(file).size;
    Assert.isTrue(await ChatsServiceTests.countIndexRowsAsync(host) > 0);

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.context.whenReclaimedAsync();

    const changes = await host.context.database.changeFeed.readAfterAsync(0);
    Assert.areEqual(JSON.stringify({ id: chat.id }), changes.filter(t => t.entityId === chat.id).map(t => t.payload).join("|"));
    Assert.isFalse(changes.some(t => t.payload.includes(ChatsServiceTests.DELETED_MARK)));
    Assert.areEqual(0, await ChatsServiceTests.countIndexRowsAsync(host));
    Assert.isFalse(readFileSync(`${file}-wal`).includes(ChatsServiceTests.DELETED_MARK));
    Assert.isTrue(statSync(file).size + ChatsServiceTests.LARGE_TEXT.length < before, `${statSync(file).size} of ${before} bytes`);
    Assert.areEqual("", host.log.besidesSessions.join("\n"));
  }

  @TestMethod
  public async aRewindLeavesNoneOfTheRemovedMessagesInTheSearchIndexOrTheChangeFeedOnceItsTransactionEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Kept", null, null), new RequestedSettings("fake", null, null), provider));
    await host.engine.waitForIdle();
    const rewound = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, ChatsServiceTests.LARGE_TEXT, null, null),
      new RequestedSettings("fake", null, null), provider));
    await host.engine.waitForIdle();
    const removed = (await host.messages.listAsync(new MessageListParams(chat.id, null))).slice(2);
    Assert.areEqual(rewound.sent.id, removed[0]?.id);
    Assert.areEqual(2, removed.length);
    const removedIds = removed.map(t => t.id);
    const file = join(host.directory.path, Resources.databaseFileName);

    await host.engine.rewindAsync(new ChatRewindParams(chat.id, rewound.sent.id, false));
    await host.context.whenReclaimedAsync();

    const changes = await host.context.database.changeFeed.readAfterAsync(0);
    Assert.areEqual(removedIds.map(t => JSON.stringify({ id: t })).join("|"), changes.filter(t => removedIds.includes(t.entityId)).map(t => t.payload).join("|"));
    Assert.areEqual(1, await ChatsServiceTests.countIndexSegmentsAsync(host));
    Assert.areEqual(1, (await host.chats.searchMessagesAsync(new ChatSearchParams("Kept", 10))).hits.length);
    Assert.areEqual(0, (await host.chats.searchMessagesAsync(new ChatSearchParams(ChatsServiceTests.DELETED_MARK.trim(), 10))).hits.length);
    Assert.isFalse(readFileSync(`${file}-wal`).includes(ChatsServiceTests.DELETED_MARK));
  }

  @TestMethod
  public async aRewindRemovesEveryHandoverSummaryThatCoversARemovedMessageAndLeavesNoneOfItsTextInTheFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Kept", null, null), new RequestedSettings("fake", null, null), provider));
    await host.engine.waitForIdle();
    const rewound = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Removed", null, null),
      new RequestedSettings("fake", null, null), provider));
    await host.engine.waitForIdle();
    const connection = host.context.database.connection;
    await new HandoverSummaryRow(chat.id, "before", 1, "Kept summary").saveAsync(connection);
    await new HandoverSummaryRow(chat.id, "at", 2, "Summary at the rewind").saveAsync(connection);
    await new HandoverSummaryRow(chat.id, "after", 3, ChatsServiceTests.LARGE_TEXT).saveAsync(connection);
    await new HandoverSummaryRow(other.id, "after", 3, "Other chat's summary").saveAsync(connection);
    await host.context.database.connection.runInTransactionAsync(t => host.context.oweReclaimAsync(t));
    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();
    const file = join(host.directory.path, Resources.databaseFileName);
    const heldBefore = readFileSync(file).includes(ChatsServiceTests.DELETED_MARK);

    await host.engine.rewindAsync(new ChatRewindParams(chat.id, rewound.sent.id, false));
    await host.context.whenReclaimedAsync();

    const kept = (await connection.queryAsync(new SqlQuery("SELECT chatId, teammateId, text FROM handoverSummaries")))
      .map(t => `${t.readString("chatId") === chat.id ? "rewound" : "other"}:${t.readString("teammateId")}:${t.readString("text")}`).sort();
    Assert.areEqual("other:after:Other chat's summary|rewound:before:Kept summary", kept.join("|"));
    Assert.isFalse(readFileSync(`${file}-wal`).includes(ChatsServiceTests.DELETED_MARK));
    Assert.isTrue(heldBefore);
    Assert.isFalse(readFileSync(file).includes(ChatsServiceTests.DELETED_MARK));
  }

  @TestMethod
  public async aReclaimThatFailsLeavesTheDeleteDoneWithTheChatsFilesRemovedLogsItAndTheNextReclaimFinishesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, ChatsServiceTests.LARGE_TEXT, null, null, [new AttachmentInput("a.txt", "text/plain", Buffer.from("a").toString("base64"), null)]),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const [attachment] = sent.sent.attachments;
    Assert.isDefined(attachment);
    Assert.isTrue(existsSync(attachment.path));
    const file = join(host.directory.path, Resources.databaseFileName);
    const connection = host.context.database.connection;
    const query = connection.queryAsync.bind(connection);
    const reclaim = mock.method(connection, "queryAsync", async (statement: SqlQuery) => {
      if (statement.text === Resources.passiveCheckpoint)
        throw new DataException("The disk is full.");
      return query(statement);
    });

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.context.whenReclaimedAsync();

    Assert.isNull(await host.chats.findAsync(chat.id));
    Assert.isFalse(existsSync(attachment.path));
    Assert.areEqual(Resources.formatSpaceNotReclaimed("DataException"), host.log.besidesSessions.join("|"));
    Assert.isTrue(statSync(`${file}-wal`).size > 0);
    reclaim.mock.restore();

    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();

    Assert.isFalse(readFileSync(`${file}-wal`).includes(ChatsServiceTests.DELETED_MARK));
    Assert.areEqual(1, host.log.besidesSessions.length);
  }

  @TestMethod
  public async refusesAFolderThatIsntAnAbsolutePathToAFolderAChatInAProjectAnUnknownChatAndAnyChangeWhileAReplyRunsInTheChatButNotInTheFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), { "a.txt": "a" });
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const inProject = await host.createChatAsync();
    const refusal = async (method: MethodName, payload: unknown): Promise<string> =>
      (await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)))).info?.name ?? "none";

    const refused = [
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, "site").toJson()),
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, join(host.directory.path, "gone")).toJson()),
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, join(site, "a.txt")).toJson()),
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(inProject.id, site).toJson()),
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams("missing", site).toJson()),
      await refusal(MethodName.ChatFolderDetach, new ChatFolderAttachParams("missing", site).toJson())
    ];
    await ChatsServiceTests.attachAsync(host, chat.id, site);
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, chat.id, "Wait"));
    await host.adapter.requested(1);
    try {
      refused.push(await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, join(host.directory.path, "chats")).toJson()),
        await refusal(MethodName.ChatFolderDetach, new ChatFolderAttachParams(chat.id, site).toJson()),
        await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(other.id, site).toJson()));
    }
    finally {
      await host.engine.cancelAsync(new MessageIdParams(sent.replies[0]?.id ?? String.empty));
      await host.engine.waitForIdle();
    }

    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.Conflict, ErrorCode.NotFound, ErrorCode.NotFound,
      ErrorCode.Conflict, ErrorCode.Conflict, "none"].join(","), refused.join(","));
    Assert.areEqual(site, (await host.chats.findAsync(chat.id))?.attachedFolder);
    Assert.areEqual(site, (await host.chats.findAsync(other.id))?.attachedFolder);
    Assert.isNull((await host.chats.findAsync(inProject.id))?.attachedFolder ?? null);
  }

  @TestMethod
  public async refusesAFolderWhoseCheckDoesntAnswerInTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const share = ChatsServiceTests.folder(join(host.directory.path, "share"), {});
    host.folderStat.hold(share);
    const before = host.folderStat.paths.length;

    const attaching = Assert.throwsAsync(() => host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, share), t => host.projects.checkFolderAsync(t, null)),
      ServiceException);
    await host.until("the held folder check", () => host.folderStat.paths.length > before);
    host.timer.advance(1_000);
    const refused = await attaching;
    host.folderStat.release(share, true);

    Assert.areEqual(`${ErrorCode.InvalidParams} ${Resources.formatFolderNotAttached(share)}`, `${refused.info.name} ${refused.message}`);
    Assert.isNull((await host.chats.findAsync(chat.id))?.attachedFolder ?? null);
  }

  @TestMethod
  public async refusesTheAttachWhenTheChatMovesIntoAProjectWhileItWaitsForARewind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    const activity = host.context.projectActivity;
    const rewind = activity.enter(site);
    const original = activity.whenReleasedAsync.bind(activity);
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      ChangeSignal.notify();
      return original();
    });

    try {
      const attaching = Assert.throwsAsync(() => host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, site), t => host.projects.checkFolderAsync(t, null)),
        ServiceException);
      await host.until("the wait for the rewind", () => waits.mock.callCount() > 0);
      await ChatsServiceTests.succeedAsync(host, MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson());
      activity.leave(rewind);
      const refused = await attaching;

      Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatChatInProject(chat.title)}`, `${refused.info.name} ${refused.message}`);
      const found = await host.chats.findAsync(chat.id);
      Assert.areEqual(`${project.id} null`, `${found?.projectId} ${found?.attachedFolder}`);
    }
    finally {
      activity.leave(rewind);
      waits.mock.restore();
    }
  }

  @TestMethod
  public async refusesAMoveIntoAProjectWhileTheChatsAttachChecksItsFolderAndLetsTheAttachFinish(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;

    try {
      const attaching = host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, site), t => host.projects.checkFolderAsync(t, null));
      await host.until("the held folder check", () => host.folderStat.paths.length > before);
      const refused = await Assert.throwsAsync(() => host.chats.moveAsync(new ChatMoveParams(chat.id, project.id)), ServiceException);
      host.folderStat.release(site, true);
      const attached = await attaching;

      const scratch = ProjectActivity.rootOf(host.context.chatFolders.pathOf(chat.id));
      Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatProjectBusy(scratch)}`, `${refused.info.name} ${refused.message}`);
      Assert.areEqual(`null ${site}`, `${attached.projectId} ${attached.attachedFolder}`);
    }
    finally {
      host.folderStat.release(site, true);
    }
  }

  @TestMethod
  public async marksTheAttachedFolderMissingWhenATurnFindsItGoneAndClearsItWhenAListingOrAnAttachFindsItBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), { "a.txt": "a" });
    await ChatsServiceTests.attachAsync(host, chat.id, site);
    await ChatsServiceTests.attachAsync(host, other.id, site);
    const listedPresent = await ChatsServiceTests.listAttachedAsync(host);
    rmSync(site, { recursive: true });

    await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, chat.id, "Work"));
    await host.engine.waitForIdle();
    const listedMissing = await ChatsServiceTests.listAttachedAsync(host);
    mkdirSync(site);
    const listedBack = await ChatsServiceTests.listAttachedAsync(host);
    rmSync(site, { recursive: true });
    await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, other.id, "Work"));
    await host.engine.waitForIdle();
    mkdirSync(site);
    await ChatsServiceTests.attachAsync(host, other.id, site);
    await ChatsServiceTests.succeedAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(chat.id, site).toJson());

    Assert.areEqual(`${site} false|${site} true|${site} false`, [listedPresent, listedMissing, listedBack].join("|"));
    Assert.areEqual(`${site} true,${site} false,${site} true,${site} false`, ChatsServiceTests.attachedChanges(host).join(","));
    Assert.areEqual(`${site} false`, await ChatsServiceTests.listAttachedAsync(host));
  }

  @TestMethod
  public async listsEveryChatInPartsFromTheOneChangedLastWithoutHoldingOneTwice(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const own = await host.chats.createAsync(new ChatCreateParams(project.id, null));
    const attached = await host.chats.createAsync(new ChatCreateParams(null, null));
    await ChatsServiceTests.attachAsync(host, attached.id, ChatsServiceTests.folder(join(host.directory.path, "site"), {}));
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (let index = 0; index < Resources.chatListPartSize; index++) {
        const time = new Date(Date.UTC(2026, 0, 1) + Math.floor(index / 3) * 1000).toISOString();
        const chat = new Chat(`chat-${String(index * 7 % Resources.chatListPartSize).padStart(4, "0")}`, null, `Chat ${index}`, time, time);
        await transaction.executeAsync(new SqlQuery(Resources.insertChat, [chat.id, null, JSON.stringify(chat.toJson()), time, time]));
      }
    });

    const first = await ChatsServiceTests.partAsync(host, new ChatListPartParams(null));
    const second = await ChatsServiceTests.partAsync(host, new ChatListPartParams(null, first.next));
    const inProject = await ChatsServiceTests.partAsync(host, new ChatListPartParams(project.id));
    const whole = await host.chats.listAsync(new ChatListParams(null));
    const chats = [...first.chats, ...second.chats];
    const expected = whole.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt) || (a.id < b.id ? 1 : -1));

    Assert.areEqual(`${Resources.chatListPartSize} 1 null`, `${first.chats.length} ${second.chats.length} ${second.next}`);
    Assert.areEqual(attached.id, chats[0]?.id);
    Assert.areEqual(JSON.stringify(expected.map(t => t.toJson())), JSON.stringify(chats.map(t => t.toJson())));
    Assert.areEqual(JSON.stringify([(await host.chats.findAsync(own.id))?.toJson()]), JSON.stringify(inProject.chats.map(t => t.toJson())));
    Assert.isNull(inProject.next);
  }

  @TestMethod
  public async givesAnEmptyObjectForAStoredChatThatIsNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    for (const [index, json] of ["[]", "7", "null"].entries())
      await host.context.database.connection.executeAsync(new SqlQuery(Resources.insertChat, [`c${index}`, project.id, json, "2026-01-01", "2026-01-01"]));

    Assert.areEqual(JSON.stringify({ chats: [{}, {}, {}], next: null }), JSON.stringify(await host.chats.listPartAsync(new ChatListPartParams(project.id))));
  }

  @TestMethod
  public async listsEachAttachedFolderOnceInTheOrderOfTheOldestChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await host.chats.createAsync(new ChatCreateParams(null, null));
    const second = await host.chats.createAsync(new ChatCreateParams(null, null));
    const third = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    const app = ChatsServiceTests.folder(join(host.directory.path, "app"), {});

    const listedNone = await ChatsServiceTests.listAttachedAsync(host);
    await ChatsServiceTests.attachAsync(host, third.id, site);
    await ChatsServiceTests.attachAsync(host, second.id, app);
    await ChatsServiceTests.attachAsync(host, first.id, site);

    Assert.areEqual(String.empty, listedNone);
    Assert.areEqual(`${site} false,${app} false`, await ChatsServiceTests.listAttachedAsync(host));
  }

  @TestMethod
  public async answersTheAttachedFolderListWithTheLastKnownStateOnceItsWaitPassesAndPublishesWhatTheCheckFindsLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    await ChatsServiceTests.attachAsync(host, chat.id, site);
    host.folderStat.hold(site);
    const asked = host.folderStat.paths.length;

    const listing = ChatsServiceTests.listAttachedAsync(host);
    await host.until("the held folder check", () => host.folderStat.paths.length > asked);
    host.timer.advance(500);
    const listed = await listing;
    const changed = host.listener.next(EventName.AttachedFolderChanged);
    rmSync(site, { recursive: true });
    host.folderStat.release(site, false);
    const change = AttachedFolderState.fromJson((await changed).payload);

    Assert.areEqual(`${site} false`, listed);
    Assert.areEqual(`${site} true`, `${change.folder} ${change.folderMissing}`);
    Assert.areEqual(`${site} true`, await ChatsServiceTests.listAttachedAsync(host));
  }

  @TestMethod
  public async keepsTheMarkOfANewerCheckWhenAnOlderListingCheckEndsLaterAndFindsTheFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    await ChatsServiceTests.attachAsync(host, chat.id, site);
    host.folderStat.hold(site);
    const asked = host.folderStat.paths.length;

    const listing = ChatsServiceTests.listAttachedAsync(host);
    await host.until("the held folder check", () => host.folderStat.paths.length > asked);
    host.timer.advance(500);
    const listed = await listing;
    rmSync(site, { recursive: true });
    await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, chat.id, "Work"));
    await host.engine.waitForIdle();
    host.folderStat.release(site, true);
    const listedAfter = await ChatsServiceTests.listAttachedAsync(host);

    Assert.areEqual(`${site} false|${site} true`, [listed, listedAfter].join("|"));
    Assert.areEqual(`${site} true`, ChatsServiceTests.attachedChanges(host).join(","));
  }

  @TestMethod
  public async refusesADeleteOfTheChatWhileItMovesIntoAProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), { "a.txt": "a" });
    await ChatsServiceTests.attachAsync(host, chat.id, site);
    const folders = host.context.chatFolders;
    const original = folders.copyToAsync.bind(folders);
    const deletes: string[] = [];
    const copy = mock.method(folders, "copyToAsync", async (chatId: string, target: string, copies: string[]): Promise<void> => {
      for (const expectedFiles of [null, 0])
        deletes.push(await host.chats.deleteAsync(new ChatIdParams(chatId), undefined, expectedFiles)
          .then(() => "deleted", (error: unknown) => error instanceof ServiceException ? error.info.name : String(error)));
      await original(chatId, target, copies);
    });
    try {
      await host.chats.moveAsync(new ChatMoveParams(chat.id, project.id));
    }
    finally {
      copy.mock.restore();
    }

    Assert.areEqual(`${ErrorCode.Conflict},${ErrorCode.Conflict}`, deletes.join(","));
    Assert.areEqual(project.id, (await host.chats.findAsync(chat.id))?.projectId);
    Assert.areEqual("a.txt", readdirSync(site).join(","));
  }

  @TestMethod
  public async checksAnAttachWithoutHoldingTheFolderOrChangingTheChatAndPassesWhileAnotherChatTurnsOrRewindsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    const inside = ChatsServiceTests.folder(join(site, "sub"), {});
    const activity = host.context.projectActivity;

    await host.chats.requireAttachableAsync(new ChatFolderAttachParams(chat.id, inside));
    const turn = activity.enterTurn(site);
    await host.chats.requireAttachableAsync(new ChatFolderAttachParams(chat.id, inside));
    activity.leave(turn);
    const rewind = activity.enter(inside);
    await host.chats.requireAttachableAsync(new ChatFolderAttachParams(chat.id, inside));
    activity.leave(rewind);
    const relative = await Assert.throwsAsync(() => host.chats.requireAttachableAsync(new ChatFolderAttachParams(chat.id, "site")), ServiceException);
    const missing = await Assert.throwsAsync(() => host.chats.requireAttachableAsync(new ChatFolderAttachParams("missing", inside)), ServiceException);

    Assert.areEqual([`${ErrorCode.InvalidParams} ${Resources.formatFolderNotAbsolute("site")}`, ErrorCode.NotFound].join("|"),
      [`${relative.info.name} ${relative.message}`, missing.info.name].join("|"));
    Assert.isNull((await host.chats.findAsync(chat.id))?.attachedFolder ?? null);
    activity.requireIdle(site);
  }

  @TestMethod
  public async detachesMovesAndDeletesChatsWhileOtherChatsTurnsHoldTheirFoldersAndHoldsNothingAfter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const activity = host.context.projectActivity;
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    const from = await host.openProjectAsync("from");
    const to = await host.openProjectAsync("to");
    const detaching = await host.chats.createAsync(new ChatCreateParams(null, null));
    await ChatsServiceTests.attachAsync(host, detaching.id, site);
    const deleting = await host.chats.createAsync(new ChatCreateParams(null, null));
    await ChatsServiceTests.attachAsync(host, deleting.id, site);
    const moving = await host.createChatAsync(from);
    const ofProject = await host.createChatAsync(to);

    const turns = [site, from.rootPath, to.rootPath].map(t => activity.enterTurn(t));
    const detached = await host.chats.detachFolderAsync(new ChatFolderAttachParams(detaching.id, site));
    const moved = await host.chats.moveAsync(new ChatMoveParams(moving.id, to.id));
    await host.chats.deleteAsync(new ChatIdParams(deleting.id));
    await host.chats.deleteAsync(new ChatIdParams(ofProject.id));
    for (const turn of turns)
      activity.leave(turn);

    Assert.areEqual(`null ${to.id}`, `${String(detached.attachedFolder)} ${String(moved.projectId)}`);
    Assert.isNull(await host.chats.findAsync(deleting.id));
    Assert.isNull(await host.chats.findAsync(ofProject.id));
    for (const root of [site, from.rootPath, to.rootPath, ChatsServiceTests.folderOf(detaching)])
      activity.requireIdle(root);
  }

  @TestMethod
  public async refusesAMoveThatCopiesIntoAProjectWhereATurnRunsAndWaitsForARewindOfTheChatsAttachedFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const activity = host.context.projectActivity;
    const project = await host.openProjectAsync();
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    await ChatsServiceTests.attachAsync(host, chat.id, site);

    const turn = activity.enterTurn(project.rootPath);
    const busy = await Assert.throwsAsync(() => host.chats.moveAsync(new ChatMoveParams(chat.id, project.id)), ServiceException);
    activity.leave(turn);
    const kept = (await host.chats.findAsync(chat.id))?.projectId ?? null;
    const moved = await ChatsServiceTests.afterRewindAsync(host, site, () => host.chats.moveAsync(new ChatMoveParams(chat.id, project.id)));

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatProjectBusy(fs.realpathSync.native(project.rootPath))}`, `${busy.info.name} ${busy.message}`);
    Assert.isNull(kept);
    Assert.areEqual(project.id, moved.projectId);
    activity.requireIdle(site);
  }

  @TestMethod
  public async waitsForARewindOfTheChatsFoldersToEndBeforeAnAttachADetachAMoveOrADelete(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    const from = await host.openProjectAsync("from");
    const to = await host.openProjectAsync("to");
    const attaching = await host.chats.createAsync(new ChatCreateParams(null, null));
    const deleting = await host.chats.createAsync(new ChatCreateParams(null, null));
    await ChatsServiceTests.attachAsync(host, deleting.id, site);
    const moving = await host.createChatAsync(from);
    const ofProject = await host.createChatAsync(to);

    const attached = await ChatsServiceTests.afterRewindAsync(host, site,
      () => host.chats.attachFolderAsync(new ChatFolderAttachParams(attaching.id, site), t => host.projects.checkFolderAsync(t, null)));
    const detached = await ChatsServiceTests.afterRewindAsync(host, site, () => host.chats.detachFolderAsync(new ChatFolderAttachParams(attaching.id, site)));
    const moved = await ChatsServiceTests.afterRewindAsync(host, to.rootPath, () => host.chats.moveAsync(new ChatMoveParams(moving.id, to.id)));
    await ChatsServiceTests.afterRewindAsync(host, site, () => host.chats.deleteAsync(new ChatIdParams(deleting.id), undefined, 0));
    await ChatsServiceTests.afterRewindAsync(host, to.rootPath, () => host.chats.deleteAsync(new ChatIdParams(ofProject.id)));

    Assert.areEqual(`${site} null ${to.id}`, `${String(attached.attachedFolder)} ${String(detached.attachedFolder)} ${String(moved.projectId)}`);
    Assert.isNull(await host.chats.findAsync(deleting.id));
    Assert.isNull(await host.chats.findAsync(ofProject.id));
  }

  @TestMethod
  public async refusesAnAttachADetachAMoveOrADeleteWhileARestoreOfItsFoldersIsStillFinishingAndWhenOneBecomesSoDuringTheWait(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const activity = host.context.projectActivity;
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    const from = await host.openProjectAsync("from");
    const to = await host.openProjectAsync("to");
    const attaching = await host.chats.createAsync(new ChatCreateParams(null, null));
    const attached = await host.chats.createAsync(new ChatCreateParams(null, null));
    await ChatsServiceTests.attachAsync(host, attached.id, site);
    const moving = await host.createChatAsync(from);
    const attach = (): Promise<unknown> =>
      host.chats.attachFolderAsync(new ChatFolderAttachParams(attaching.id, site), t => host.projects.checkFolderAsync(t, null));
    const late = [activity.enter(site), activity.enter(to.rootPath)];
    let refused: readonly string[];
    try {
      for (const lease of late)
        activity.holdForRestore(lease);
      refused = await Promise.all([attach(), host.chats.detachFolderAsync(new ChatFolderAttachParams(attached.id, site)),
        host.chats.deleteAsync(new ChatIdParams(attached.id), undefined, 0), host.chats.moveAsync(new ChatMoveParams(moving.id, to.id))]
        .map(t => t.then(() => "done", (error: unknown) => error instanceof ServiceException ? `${error.info.name} ${error.message}` : "other")));
    }
    finally {
      for (const lease of late)
        activity.leave(lease);
    }
    const rewind = activity.enter(site);
    const original = activity.whenReleasedAsync.bind(activity);
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      ChangeSignal.notify();
      return original();
    });
    let becameLate: string;
    try {
      const waiting = attach().then(() => "done", (error: unknown) => error instanceof ServiceException ? error.message : "other");
      await host.until("the wait for the rewind", () => waits.mock.callCount() > 0);
      activity.holdForRestore(rewind);
      becameLate = await waiting;
    }
    finally {
      waits.mock.restore();
      activity.leave(rewind);
    }

    const [atSite, atTo] = [site, to.rootPath].map(t => Resources.formatRestoreFinishing(fs.realpathSync.native(t)));
    Assert.areEqual([atSite, atSite, atSite, atTo].map(t => `${ErrorCode.Conflict} ${t}`).join("\n"), refused.join("\n"));
    Assert.areEqual(atSite, becameLate);
    const kept = await Promise.all([attaching, attached, moving].map(t => host.chats.findAsync(t.id)));
    Assert.areEqual(`null ${site} ${from.id}`, `${String(kept[0]?.attachedFolder)} ${String(kept[1]?.attachedFolder)} ${String(kept[2]?.projectId)}`);
  }

  @TestMethod
  public async refusesADeleteInAGivenTransactionWhileTheProjectIsRewoundButNotWhileAnotherChatTurnsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const activity = host.context.projectActivity;
    const project = await host.openProjectAsync();
    const kept = await host.createChatAsync(project);
    const deleted = await host.createChatAsync(project);

    const rewind = activity.enter(project.rootPath);
    const refused = await Assert.throwsAsync(() => host.context.database.connection.runInTransactionAsync(
      t => host.chats.deleteAsync(new ChatIdParams(kept.id), t)), ServiceException);
    activity.leave(rewind);
    const turn = activity.enterTurn(project.rootPath);
    await host.context.database.connection.runInTransactionAsync(t => host.chats.deleteAsync(new ChatIdParams(deleted.id), t));
    activity.leave(turn);

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatProjectBusy(fs.realpathSync.native(project.rootPath))}`, `${refused.info.name} ${refused.message}`);
    Assert.isNotNull(await host.chats.findAsync(kept.id));
    Assert.isNull(await host.chats.findAsync(deleted.id));
  }

  @TestMethod
  public async refusesTheAttachCheckWhileAReplyRunsInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    host.adapter.holdUntilAbort = true;

    const sent = await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, chat.id, "Meanwhile"));
    await host.adapter.requested(1);
    const refused = await Assert.throwsAsync(() => host.chats.requireAttachableAsync(new ChatFolderAttachParams(chat.id, site)), ServiceException);
    await host.engine.cancelAsync(new MessageIdParams(sent.replies[0]?.id ?? String.empty));
    await host.engine.waitForIdle();

    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
  }

  @TestMethod
  public async refusesTheAttachWhenAReplyStartsInTheChatWhileItsFolderIsChecked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;
    host.adapter.holdUntilAbort = true;

    const attaching = Assert.throwsAsync(() => host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, site), t => host.projects.checkFolderAsync(t, null)),
      ServiceException);
    await host.until("the held folder check", () => host.folderStat.paths.length > before);
    const sent = await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, chat.id, "Meanwhile"));
    await host.adapter.requested(1);
    host.folderStat.release(site, true);
    const refused = await attaching;
    await host.engine.cancelAsync(new MessageIdParams(sent.replies[0]?.id ?? String.empty));
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatReplyInProgress("Meanwhile")}`, `${refused.info.name} ${refused.message}`);
    Assert.isNull((await host.chats.findAsync(chat.id))?.attachedFolder ?? null);
    Assert.areEqual(chat.folder, host.adapter.requests[0]?.workingDirectory);
  }

  @TestMethod
  public async neverTouchesTheAttachedFolderWhenTheChatIsDeletedMovedOrItsOwnFolderSweptEvenWithItsOwnFolderGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const deleted = await host.chats.createAsync(new ChatCreateParams(null, null));
    const moved = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), { "a.txt": "a" });
    const other = ChatsServiceTests.folder(join(host.directory.path, "other"), { "b.txt": "b" });
    await ChatsServiceTests.attachAsync(host, deleted.id, site);
    await ChatsServiceTests.attachAsync(host, moved.id, other);
    await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, deleted.id, "Work"));
    await host.engine.waitForIdle();
    rmSync(deleted.folder ?? String.empty, { recursive: true });

    await ChatsServiceTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(deleted.id).toJson());
    const inProject = Chat.fromJson(await ChatsServiceTests.succeedAsync(host, MethodName.ChatMove,
      new ChatMoveParams(moved.id, project.id).toJson()));
    await host.engine.sweepFoldersAsync(new AbortController().signal);

    Assert.areEqual("a.txt b.txt", `${readdirSync(site).join(",")} ${readdirSync(other).join(",")}`);
    Assert.areEqual("null null", `${inProject.attachedFolder} ${inProject.folder}`);
    Assert.isFalse(existsSync(join(project.rootPath, "b.txt")));
    Assert.isFalse(existsSync(moved.folder ?? String.empty));
    Assert.areEqual(moved.id, host.checkpoints.deletes.map(t => t.folder.identity).join(","));
  }

  private static async countIndexRowsAsync(host: CoreHost): Promise<number> {
    const [row] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messageText_data WHERE id > 10"));
    Assert.isDefined(row);
    return row.readInteger("count");
  }

  private static async countIndexSegmentsAsync(host: CoreHost): Promise<number> {
    const [row] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT count(DISTINCT id >> 37) AS count FROM messageText_data WHERE id > 10"));
    Assert.isDefined(row);
    return row.readInteger("count");
  }

  @TestMethod
  public async keepsATitleAPersonChoseAndGivesAMadeOneOnlyWithoutOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();

    const given = await host.chats.giveTitleAsync(chat.id, "Made");
    Assert.areEqual("Made", given?.title);
    Assert.areEqual(chat.updatedAt, given?.updatedAt);
    Assert.isFalse(given?.edited ?? true);
    Assert.isFalse(given?.titleChosen ?? true);
    Assert.areEqual("Made", (await host.chats.findAsync(chat.id))?.title);
    const feed = await ChatsServiceTests.lastChangeAsync(host);
    Assert.isNull(await host.chats.giveTitleAsync("missing", "Made"));
    Assert.areEqual(feed, await ChatsServiceTests.lastChangeAsync(host));
    await host.chats.giveTitleAsync(chat.id, "Made");
    Assert.areEqual(feed + 1, await ChatsServiceTests.lastChangeAsync(host));

    const renamed = await host.chats.renameAsync(new ChatRenameParams(chat.id, "Chosen"));
    Assert.isTrue(renamed.titleChosen);
    Assert.isTrue(renamed.edited);
    Assert.isNull(await host.chats.giveTitleAsync(chat.id, "Made again"));
    Assert.areEqual("Chosen", (await host.chats.findAsync(chat.id))?.title);
  }

  @TestMethod
  public async managesMembershipsIdempotentlyAndStartsFreshAfterRemoval(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const chat = await host.createChatAsync();
    const params = new ChatMemberParams(chat.id, teammate.id);
    const member = await host.chats.addMemberAsync(params);
    const feedCount = await ChatsServiceTests.lastChangeAsync(host);
    Assert.areEqual(member.joinedAt, (await host.chats.addMemberAsync(params)).joinedAt);
    Assert.areEqual(feedCount, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    await host.chats.setMemberSessionAsync(params, "session", true);
    Assert.areEqual("session", (await host.chats.addMemberAsync(params)).nativeSessionId);
    Assert.isTrue((await host.chats.findMemberAsync(params))?.resumedNativeSession ?? false);
    await host.chats.removeMemberAsync(params);
    await host.chats.removeMemberAsync(params);
    Assert.isNull(await host.chats.findMemberAsync(params));
    Assert.isNull((await host.chats.addMemberAsync(params)).nativeSessionId);
    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    Assert.isNull(await host.chats.findMemberAsync(params));
    Assert.isDefined(await host.teammates.findAsync(teammate.id));
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(0)).some(t =>
      t.entity === ChangeEntity.ChatMember && t.entityId === JSON.stringify([chat.id, teammate.id]) && t.operation === ChangeOperation.Delete));
    await Assert.throwsAsync(() => host.chats.listMembersAsync(new ChatIdParams("missing")), ServiceException);
    await Assert.throwsAsync(() => host.chats.addMemberAsync(params), ServiceException);
    await Assert.throwsAsync(() => host.chats.removeMemberAsync(params), ServiceException);
    await Assert.throwsAsync(() => host.chats.setMemberSessionAsync(params, "session", false), ServiceException);
    const another = await host.createChatAsync();
    await Assert.throwsAsync(() => host.chats.addMemberAsync(new ChatMemberParams(another.id, "missing")), ServiceException);
  }

  @TestMethod
  public async removesAnIdleTeammateWhileAnotherOnesReplyRunsAndRefusesOneWhoseOwnReplyRunsNamingIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const ann = await host.teammates.createAsync(new TeammateCreateParams("Ann", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null, ann.id));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "Work", null, null, [], [], ann.id));
    await host.adapter.requested(1);
    const reply = sent.replies[0]?.id ?? String.empty;
    try {
      await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, bob.id));
      const refused = await Assert.throwsAsync(() => host.chats.removeMemberAsync(new ChatMemberParams(chat.id, ann.id)), ServiceException);

      Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatMemberReplyInProgress("Work")}`, `${refused.info.name} ${refused.message}`);
      Assert.areEqual(ann.id, (await host.chats.listMembersAsync(new ChatIdParams(chat.id))).map(t => t.teammateId).join(","));
      Assert.areEqual(ann.id, sent.replies[0]?.teammateId);
    }
    finally {
      await host.engine.cancelAsync(new MessageIdParams(reply));
      await host.engine.waitForIdle();
    }
  }

  @TestMethod
  public async setsAMembersModeForItsChatKeepingItsSessionAndRecordsTheChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.createProviderAsync()).id, Harness.Provider, null, null));
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const params = new ChatMemberParams(chat.id, teammate.id);
    await host.chats.addMemberAsync(params);
    await host.chats.addMemberAsync(new ChatMemberParams(other.id, teammate.id));
    await host.chats.setMemberSessionAsync(params, "session", true);
    const feedCount = await ChatsServiceTests.lastChangeAsync(host);

    const set = await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, "plan"));
    const kept = await host.chats.setMemberSessionAsync(params, "next", false);
    const cleared = await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, null));

    Assert.areEqual("plan session true", `${set.mode} ${set.nativeSessionId} ${String(set.resumedNativeSession)}`);
    Assert.areEqual("plan", kept.mode);
    Assert.isNull(cleared.mode);
    Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(other.id, teammate.id)))?.mode);
    Assert.areEqual(feedCount + 3, await ChatsServiceTests.lastChangeAsync(host));
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(feedCount)).every(t => t.entity === ChangeEntity.ChatMember && t.operation === ChangeOperation.Update));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, "missing", "plan")),
      ServiceException)).info.name);
  }

  @TestMethod
  public async setsAMembersModelAndEffortForItsChatKeepingItsSessionAndModeAndRecordsTheChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.createProviderAsync()).id, Harness.Provider, "m1", "low"));
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const params = new ChatMemberParams(chat.id, teammate.id);
    await host.chats.addMemberAsync(params);
    await host.chats.addMemberAsync(new ChatMemberParams(other.id, teammate.id));
    await host.chats.setMemberSessionAsync(params, "session", true);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, "plan"));
    const feedCount = await ChatsServiceTests.lastChangeAsync(host);

    const set = await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, teammate.id, new ChatMemberSettings("m2", "high")));
    const kept = await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, null));
    const cleared = await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, teammate.id, null));

    Assert.areEqual("m2 high plan session true",
      `${String(set.settings?.model)} ${String(set.settings?.effort)} ${String(set.mode)} ${String(set.nativeSessionId)} ${String(set.resumedNativeSession)}`);
    Assert.areEqual("high", kept.settings?.effort);
    Assert.isNull(cleared.settings);
    Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(other.id, teammate.id)))?.settings);
    Assert.areEqual("m1 low", `${String((await host.teammates.findAsync(teammate.id))?.model)} ${String((await host.teammates.findAsync(teammate.id))?.effort)}`);
    Assert.areEqual(feedCount + 3, await ChatsServiceTests.lastChangeAsync(host));
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(feedCount)).every(t => t.entity === ChangeEntity.ChatMember && t.operation === ChangeOperation.Update));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, "missing", null)),
      ServiceException)).info.name);
  }

  @TestMethod
  public async turnsAChatsPlanFirstOnAndOffKeepingItsUpdateTimeAndRecordsOnlyAChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const feedCount = await ChatsServiceTests.lastChangeAsync(host);

    const on = await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const again = await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const stored = await ChatsServiceTests.chatAsync(host, chat.id);
    const off = await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, false));

    Assert.areEqual(JSON.stringify([true, true, true, false]), JSON.stringify([on.planFirst, again.planFirst, stored.planFirst, off.planFirst]));
    Assert.areEqual(chat.updatedAt, stored.updatedAt);
    Assert.isFalse((await ChatsServiceTests.chatAsync(host, chat.id)).planFirst);
    Assert.areEqual(feedCount + 2, await ChatsServiceTests.lastChangeAsync(host));
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(feedCount)).every(t => t.entity === ChangeEntity.Chat && t.operation === ChangeOperation.Update));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.setPlanFirstAsync(new ChatPlanFirstParams("missing", true)), ServiceException)).info.name);
  }

  @TestMethod
  public async approvesAndReopensEachMembersPlanOnItsOwnAndPlansFirstForEveryMemberAgainOnceTurnedOnRecordingOnlyAChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const members = async (): Promise<string> => {
      const found = await ChatsServiceTests.chatAsync(host, chat.id);
      return ["t-bob", "t-carol", null].map(t => found.plansFirst(t)).join(",");
    };
    const feedCount = await ChatsServiceTests.lastChangeAsync(host);

    const notPlanning = await host.chats.approvePlanAsync(chat.id, "t-bob");
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.chats.approvePlanAsync(chat.id, "t-bob", undefined, () => false);
    const withdrawn = await members();
    await host.chats.approvePlanAsync(chat.id, "t-bob");
    const bob = await members();
    await host.chats.approvePlanAsync(chat.id, "t-bob");
    await host.chats.approvePlanAsync(chat.id, null);
    const both = await members();
    await host.chats.reopenPlanAsync(chat.id, "t-bob");
    const reopened = await members();
    await host.chats.reopenPlanAsync(chat.id, "t-bob");
    await host.chats.approvePlanAsync(chat.id, "t-bob");
    const stored = await ChatsServiceTests.chatAsync(host, chat.id);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const again = await members();

    Assert.areEqual(JSON.stringify(chat.toJson()), JSON.stringify(notPlanning.toJson()));
    Assert.areEqual("true,true,true", withdrawn);
    Assert.areEqual("false,true,true", bob);
    Assert.areEqual("false,true,false", both);
    Assert.areEqual("true,true,false", reopened);
    Assert.areEqual("true,true,true", again);
    Assert.areEqual(chat.updatedAt, stored.updatedAt);
    Assert.areEqual(feedCount + 6, await ChatsServiceTests.lastChangeAsync(host));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.approvePlanAsync("missing", null), ServiceException)).info.name);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.reopenPlanAsync("missing", null), ServiceException)).info.name);
  }

  @TestMethod
  public async rollsBackProviderChangesAndDeletionWhenAnyMembershipIsBusy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const replacement = await host.createProviderAsync("fake", "Replacement");
    const first = await host.createChatAsync();
    const second = await host.createChatAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const firstMember = new ChatMemberParams(first.id, teammate.id);
    const secondMember = new ChatMemberParams(second.id, teammate.id);
    await host.chats.addMemberAsync(firstMember);
    await host.chats.addMemberAsync(secondMember);
    await host.chats.setMemberSessionAsync(firstMember, "first-session", false);
    await host.chats.setMemberSessionAsync(secondMember, "second-session", false);
    const provenance = new Provenance(provider.id, new RequestedSettings("fake", null, null),
      new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message("busy", second.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], provenance, "t", null, null);
    await host.messages.insertAsync(reply);
    const before = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    await Assert.throwsAsync(() => host.teammates.updateAsync(new TeammateUpdateParams(teammate.id, "Alice", null, replacement.id,
      Harness.Provider, null, null)), ServiceException);
    Assert.areEqual(provider.id, (await host.teammates.findAsync(teammate.id))?.providerId);
    Assert.areEqual("first-session", (await host.chats.findMemberAsync(firstMember))?.nativeSessionId);
    await Assert.throwsAsync(() => host.teammates.deleteAsync(new TeammateIdParams(teammate.id)), ServiceException);
    Assert.isFalse(await host.chats.findMemberAsync(firstMember) === null);
    Assert.areEqual(before, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    await host.teammates.updateAsync(new TeammateUpdateParams(teammate.id, "Alice", "New role", provider.id, Harness.Provider, "new-model", "low"));
    Assert.areEqual("second-session", (await host.chats.findMemberAsync(secondMember))?.nativeSessionId);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Cancelled, "end"));
    await host.teammates.deleteAsync(new TeammateIdParams(teammate.id));
    Assert.isNull(await host.chats.findMemberAsync(firstMember));
    Assert.isNull(await host.chats.findMemberAsync(secondMember));
  }

  @TestMethod
  public async resetsAndRemovesATeammatesMembershipsInATransactionOfItsOwnWhenGivenNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const params = new ChatMemberParams((await host.createChatAsync()).id, teammate.id);
    await host.chats.addMemberAsync(params);
    await host.chats.setMemberSessionAsync(params, "first-session", true, provider.id);

    await host.chats.resetTeammateSessionsAsync(teammate.id);
    const afterTeammateReset = await host.chats.findMemberAsync(params);
    await host.chats.setMemberSessionAsync(params, "second-session", false, provider.id);
    await host.chats.resetProviderSessionsAsync(provider.id);
    const afterProviderReset = await host.chats.findMemberAsync(params);
    await host.chats.removeTeammateMembersAsync(teammate.id);

    Assert.areEqual(JSON.stringify([null, false]), JSON.stringify([afterTeammateReset?.nativeSessionId, afterTeammateReset?.resumedNativeSession]));
    Assert.isNotNull(afterProviderReset);
    Assert.isNull(afterProviderReset.nativeSessionId);
    Assert.isNull(await host.chats.findMemberAsync(params));
  }

  @TestMethod
  public async putsBackTheKeptSessionsWithTheEarlierOneAndForgetsThemTogether(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, work.id, Harness.Provider, null, null));
    const params = new ChatMemberParams((await host.createChatAsync()).id, teammate.id);
    await host.chats.addMemberAsync(params);
    await host.chats.setMemberSessionAsync(params, "first-session", false, work.id);
    const before = await host.chats.setMemberSessionAsync(params, "second-session", false, spare.id);
    await host.chats.setMemberSessionAsync(params, "first-session", true, work.id);

    const isRestored = await host.chats.restoreMemberSessionAsync("first-session", before);
    const restored = await host.chats.findMemberAsync(params);
    const forgotten = await host.chats.forgetMemberSessionsAsync(params);

    Assert.isTrue(isRestored);
    Assert.areEqual(JSON.stringify(before.toJson()), JSON.stringify(restored?.toJson()));
    Assert.areEqual("first-session", before.keptSessionOn(work.id));
    Assert.areEqual("null 0", `${forgotten.nativeSessionId} ${forgotten.keptSessions.length}`);
  }

  @TestMethod
  public async preservesInsertionOrderWhenCreationTimesTie(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const timestamp = "2026-09-14T00:00:00.000Z";
    const first = new Chat("00000000-0000-7000-8000-000000000002", project.id, "first", timestamp, timestamp);
    const second = new Chat("00000000-0000-7000-8000-000000000001", project.id, "second", timestamp, timestamp);
    for (const chat of [first, second])
      await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
        [chat.id, project.id, JSON.stringify(chat.toJson()), timestamp, timestamp]));

    Assert.areEqual([first.id, second.id].join(","), (await host.chats.listAsync(new ChatListParams(project.id))).map(t => t.id).join(","));
  }

  @TestMethod
  public async refusesToDeleteAnUnreconciledOpenReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(new Message("orphan", chat.id, 0, MessageAuthor.User, null, MessageStatus.Running, [], null, "t", null, null));
    const failure = await Assert.throwsAsync(() => host.chats.deleteAsync(new ChatIdParams(chat.id)), ServiceException);
    Assert.areEqual(ErrorCode.Conflict, failure.info.name);
    Assert.isNotNull(await host.chats.findAsync(chat.id));
  }

  @TestMethod
  public async createsListsAndFindsChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();

    const untitled = await host.chats.createAsync(new ChatCreateParams(project.id, null));
    const titled = await host.chats.createAsync(new ChatCreateParams(project.id, "Login"));
    const listed = await host.chats.listAsync(new ChatListParams(project.id));

    Assert.areEqual("New chat", untitled.title);
    Assert.areEqual("Login", titled.title);
    Assert.areEqual(project.id, titled.projectId);
    Assert.areEqual([untitled.id, titled.id].join(","), listed.map(t => t.id).join(","));
    Assert.areEqual("Login", (await host.chats.findAsync(titled.id))?.title);
    Assert.isNull(await host.chats.findAsync("nope"));
    Assert.areEqual(2, (await host.context.database.changeFeed.readAfterAsync(0)).filter(t => t.entity === ChangeEntity.Chat).length);
  }

  @TestMethod
  public async listsTheProjectsChatsWithNoMessageAndNoDraftContent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const blank = await host.createChatAsync(project);
    const spaced = await host.createChatAsync(project);
    const worded = await host.createChatAsync(project);
    const attached = await host.createChatAsync(project);
    const discarded = await host.createChatAsync(project);
    const sent = await host.createChatAsync(project);
    await host.createChatAsync(await host.openProjectAsync("beta"));
    await host.drafts.saveAsync(new DraftSaveParams(spaced.id, " \n\t", []));
    await host.drafts.saveAsync(new DraftSaveParams(worded.id, "Look", []));
    await host.drafts.saveAsync(new DraftSaveParams(attached.id, "", [new AttachmentInput("a.txt", "text/plain", Buffer.from("a").toString("base64"), null)]));
    const draft = await host.drafts.saveAsync(new DraftSaveParams(discarded.id, "Gone", []));
    await host.drafts.discardAsync(new DraftDiscardParams(discarded.id, draft.revision));
    await host.messages.insertAsync(new Message("m", sent.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));

    const empty = await host.chats.listEmptyAsync(new ChatListParams(project.id));

    Assert.areEqual([blank.id, spaced.id, discarded.id].join(","), empty.map(t => t.id).join(","));
  }

  @TestMethod
  public async leavesOutOfTheEmptyChatsOneThePersonRenamedMovedChoseSettingsForOrChangedTheTeammatesOf(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const other = await host.openProjectAsync("beta");
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const untouched = await host.createChatAsync(project);
    const kept = await host.createChatAsync(project);
    const renamed = await host.createChatAsync(project);
    const chosen = await host.createChatAsync(project);
    const joined = await host.createChatAsync(project);
    const left = await host.createChatAsync(project);
    const moved = await host.createChatAsync(other);
    const started = await host.chats.createAsync(new ChatCreateParams(project.id, null, bob.id));
    await host.chats.setResponderAsync(new ChatResponderParams(kept.id, new ChatResponder(bob.id)));
    await host.chats.renameAsync(new ChatRenameParams(renamed.id, "Login"));
    await host.chats.setResponderAsync(new ChatResponderParams(chosen.id, new ChatResponder(bob.id), true));
    await host.chats.addMemberAsync(new ChatMemberParams(joined.id, bob.id));
    await host.chats.addMemberAsync(new ChatMemberParams(left.id, bob.id));
    await host.chats.removeMemberAsync(new ChatMemberParams(left.id, bob.id));
    await host.chats.moveAsync(new ChatMoveParams(moved.id, project.id));

    const empty = await host.chats.listEmptyAsync(new ChatListParams(project.id));

    Assert.areEqual([untouched.id, kept.id, started.id].join(","), empty.map(t => t.id).join(","));
    Assert.areEqual(bob.id, (await host.chats.listMembersAsync(new ChatIdParams(started.id))).map(t => t.teammateId).join(","));
    for (const chat of [renamed, chosen, joined, left, moved])
      Assert.isTrue((await host.chats.findAsync(chat.id))?.edited ?? false);
    Assert.isFalse(started.edited || ((await host.chats.findAsync(kept.id))?.edited ?? true));
  }

  @TestMethod
  public async marksAChatEditedOnceAndNotForATeammateItAlreadyHasOrALeaveThatChangesNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const ann = await host.teammates.createAsync(new TeammateCreateParams("Ann", null, provider.id, Harness.Provider, null, null));
    const started = await host.chats.createAsync(new ChatCreateParams((await host.openProjectAsync()).id, null, bob.id));
    const updates = async (): Promise<number> => (await host.context.database.changeFeed.readAfterAsync(0))
      .filter(t => t.entity === ChangeEntity.Chat && t.entityId === started.id && t.operation === ChangeOperation.Update).length;

    await host.chats.addMemberAsync(new ChatMemberParams(started.id, bob.id));
    await host.chats.removeMemberAsync(new ChatMemberParams(started.id, ann.id));

    Assert.isFalse((await host.chats.findAsync(started.id))?.edited ?? true);
    Assert.areEqual(0, await updates());
    await host.chats.addMemberAsync(new ChatMemberParams(started.id, ann.id));
    await host.chats.removeMemberAsync(new ChatMemberParams(started.id, ann.id));
    Assert.isTrue((await host.chats.findAsync(started.id))?.edited ?? false);
    Assert.areEqual(1, await updates());
  }

  @TestMethod
  public async startsNoChatAndLogsNothingWhenTheTeammateItStartsWithIsMissing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const logged = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const failure = await Assert.throwsAsync(() => host.chats.createAsync(new ChatCreateParams(project.id, null, "gone")), ServiceException);

    Assert.areEqual(ErrorCode.NotFound, failure.info.name);
    Assert.areEqual(0, (await host.chats.listAsync(new ChatListParams(project.id))).length);
    Assert.areEqual(logged, (await host.context.database.changeFeed.readAfterAsync(0)).length);
  }

  @TestMethod
  public async rejectsAnUnknownProject(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const failure = await Assert.throwsAsync(() => host.chats.createAsync(new ChatCreateParams("nope", null)), ServiceException);

    Assert.areEqual(ErrorCode.NotFound, failure.info.name);
  }

  @TestMethod
  public async movesAChatToAnotherProjectAndLogsTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.openProjectAsync("beta");

    const moved = await host.chats.moveAsync(new ChatMoveParams(chat.id, other.id));

    Assert.areEqual(other.id, moved.projectId);
    Assert.areEqual(other.id, (await host.chats.findAsync(chat.id))?.projectId);
    Assert.areEqual(1, (await host.chats.listAsync(new ChatListParams(other.id))).length);
    Assert.areEqual(0, (await host.chats.listAsync(new ChatListParams(chat.projectId))).length);
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
    const missingChat = await Assert.throwsAsync(() => host.chats.moveAsync(new ChatMoveParams("nope", other.id)), ServiceException);
    Assert.areEqual(ErrorCode.NotFound, missingChat.info.name);
    const missingProject = await Assert.throwsAsync(() => host.chats.moveAsync(new ChatMoveParams(chat.id, "nope")), ServiceException);
    Assert.areEqual(ErrorCode.NotFound, missingProject.info.name);
  }

  @TestMethod
  public async refusesAMoveOrDeleteOfAChatWithoutAProjectWhoseFolderGainedAFileAfterItsCountAndActsOnTheCountItHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("beta");
    const moving = await host.chats.createAsync(new ChatCreateParams(null, null));
    const deleting = await host.chats.createAsync(new ChatCreateParams(null, null));
    for (const chat of [moving, deleting]) {
      const folder = host.context.chatFolders.prepare(chat.id);
      writeFileSync(join(folder, "counted.txt"), "counted");
      writeFileSync(join(folder, "late.txt"), "written after the count");
    }

    const moveRefused = await Assert.throwsAsync(() => host.chats.moveAsync(new ChatMoveParams(moving.id, project.id, 1)), ServiceException);
    const deleteRefused = await Assert.throwsAsync(() => host.chats.deleteAsync(new ChatIdParams(deleting.id), undefined, 1), ServiceException);

    for (const failure of [moveRefused, deleteRefused]) {
      Assert.areEqual(ErrorCode.Conflict, failure.info.name);
      Assert.areEqual(Resources.formatChatFilesChanged(1, 2), failure.message);
    }
    Assert.isFalse(existsSync(join(project.rootPath, "counted.txt")));
    Assert.isNull((await host.chats.findAsync(moving.id))?.projectId);
    Assert.isNotNull(await host.chats.findAsync(deleting.id));
    await host.chats.moveAsync(new ChatMoveParams(moving.id, project.id, 2));
    await host.chats.deleteAsync(new ChatIdParams(deleting.id), undefined, 2);
    const ofProject = await host.createChatAsync(project);
    await host.chats.deleteAsync(new ChatIdParams(ofProject.id), undefined, 5);
    Assert.isTrue(existsSync(join(project.rootPath, "late.txt")));
    Assert.isNull(await host.chats.findAsync(deleting.id));
    Assert.isNull(await host.chats.findAsync(ofProject.id));
  }

  @TestMethod
  public async holdsTheFolderOfAChatWithoutAProjectFromItsCountThroughItsDeleteSoNoTurnStartsInBetween(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folders = host.context.chatFolders;
    writeFileSync(join(folders.prepare(chat.id), "counted.txt"), "counted");
    const turns: (string | null)[] = [];
    const original = folders.countFilesAsync.bind(folders);
    const count = mock.method(folders, "countFilesAsync", (chatId: string): Promise<number> => {
      turns.push(host.context.projectActivity.tryEnterTurn(folders.pathOf(chatId)));
      return original(chatId);
    });
    try {
      await host.chats.deleteAsync(new ChatIdParams(chat.id), undefined, 1);
    }
    finally {
      count.mock.restore();
    }

    Assert.areEqual("null", turns.map(t => String(t)).join(","));
    Assert.isNull(await host.chats.findAsync(chat.id));
    host.context.projectActivity.requireIdle(folders.pathOf(chat.id));
  }

  @TestMethod
  public async renamesAChatAndLogsTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();

    const renamed = await host.chats.renameAsync(new ChatRenameParams(chat.id, "Renamed"));

    Assert.areEqual("Renamed", renamed.title);
    Assert.areEqual("Renamed", (await host.chats.findAsync(chat.id))?.title);
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.renameAsync(new ChatRenameParams("nope", "x")), ServiceException)).info.name);
  }

  @TestMethod
  public async touchesAChatSoItListsFirstAmongTheNewestAndLogsTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const timestamp = "2026-09-14T00:00:00.000Z";
    const old = new Chat("00000000-0000-7000-8000-000000000001", project.id, "Login", timestamp, timestamp);
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
      [old.id, project.id, JSON.stringify(old.toJson()), timestamp, timestamp]));

    const touched = await host.chats.touchAsync(new ChatIdParams(old.id));

    Assert.areEqual("Login", touched.title);
    Assert.areEqual(timestamp, touched.createdAt);
    Assert.isTrue(touched.updatedAt > timestamp);
    Assert.areEqual(touched.updatedAt, (await host.chats.findAsync(old.id))?.updatedAt);
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.touchAsync(new ChatIdParams("nope")), ServiceException)).info.name);
  }

  @TestMethod
  public async setsAndClearsTheChosenTeammateOrDefaultTeammateKeepingTheUpdateTimeAndLogsTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const timestamp = "2026-09-14T00:00:00.000Z";
    const old = new Chat("00000000-0000-7000-8000-000000000001", project.id, "Login", timestamp, timestamp);
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
      [old.id, project.id, JSON.stringify(old.toJson()), timestamp, timestamp]));
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Reviews", provider.id, Harness.Provider, null, null));
    const fallback = (providerId: string | null, kind: string = "fake"): ChatResponder =>
      new ChatResponder(null, new RequestedSettings(kind, "m1", null), providerId);
    const updatedAt = async (): Promise<string | undefined> =>
      (await host.context.database.connection.queryAsync(new SqlQuery("SELECT updatedAt FROM chats WHERE id = ?", [old.id])))[0]?.readString("updatedAt");

    const chosen = await host.chats.setResponderAsync(new ChatResponderParams(old.id, new ChatResponder(bob.id)));

    Assert.areEqual([bob.id, timestamp, bob.id, timestamp].join(","),
      [chosen.responder?.teammateId, chosen.updatedAt, (await host.chats.findAsync(old.id))?.responder?.teammateId, await updatedAt()].join(","));
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
    await host.chats.setResponderAsync(new ChatResponderParams(old.id, fallback(provider.id)));
    const stored = (await host.chats.findAsync(old.id))?.responder;
    Assert.areEqual(`null fake m1 ${provider.id}`, `${stored?.teammateId} ${stored?.requested?.kind} ${stored?.requested?.model} ${stored?.providerId}`);
    Assert.isNull((await host.chats.setResponderAsync(new ChatResponderParams(old.id, null))).responder);
    Assert.isNull((await host.chats.findAsync(old.id))?.responder);
    const refusals = await Promise.all([new ChatResponderParams("nope", new ChatResponder(bob.id)), new ChatResponderParams(old.id, new ChatResponder("gone")),
      new ChatResponderParams(old.id, fallback("gone")), new ChatResponderParams(old.id, fallback(provider.id, "codex"))]
      .map(async t => (await Assert.throwsAsync(() => host.chats.setResponderAsync(t), ServiceException)).info.name));
    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.InvalidParams].join(","), refusals.join(","));
    Assert.isNull((await host.chats.findAsync(old.id))?.responder);
  }

  @TestMethod
  public async startsAResponderOnlyInAChatThatHoldsNoneAndReturnsTheResponderItHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Reviews", provider.id, Harness.Provider, null, null));
    const chat = await host.chats.createAsync(new ChatCreateParams(project.id, null));
    const fallback = new ChatResponder(null, new RequestedSettings("fake", "m1", null), provider.id);

    const started = await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(bob.id), false, true));
    const feed = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    const kept = await host.chats.setResponderAsync(new ChatResponderParams(chat.id, fallback, false, true));

    Assert.areEqual([bob.id, bob.id, bob.id].join(","),
      [started.responder?.teammateId, kept.responder?.teammateId, (await host.chats.findAsync(chat.id))?.responder?.teammateId].join(","));
    Assert.areEqual(feed, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    Assert.isFalse(kept.edited);
  }

  @TestMethod
  public async keepsAnOrganizationChatToItsOwnTeammateAndHidesTheOthersOfAnEarlierVersionUntilItIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const [bob, carol, dana] = [await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null)),
      await host.teammates.createAsync(new TeammateCreateParams("Carol", null, provider.id, Harness.Provider, null, null)),
      await host.teammates.createAsync(new TeammateCreateParams("Dana", null, provider.id, Harness.Provider, null, null))];
    const chat = await host.createChatAsync();
    await EarlierOrganizationChat.takeAsync(host, chat, bob, carol);

    const refused: unknown[] = [];
    for (const other of [carol, dana])
      refused.push(await host.chats.addMemberAsync(new ChatMemberParams(chat.id, other.id)).then(() => null, (error: unknown) => error));
    const own = await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    const listed = await host.chats.listMembersAsync(new ChatIdParams(chat.id));
    const stored = await EarlierOrganizationChat.storedMembersAsync(host, chat);
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    const refusal = `${ErrorCode.InvalidParams}:${Resources.organizationChatHoldsOneTeammate}`;
    Assert.areEqual([refusal, refusal].join("|"), refused.map(t => t instanceof ServiceException ? `${t.info.name}:${t.message}` : String(t)).join("|"));
    Assert.areEqual(`${bob.id},${bob.id}`, [own, ...listed].map(t => t.teammateId).join(","));
    Assert.areEqual("2,0", `${stored},${await EarlierOrganizationChat.storedMembersAsync(host, chat)}`);
  }

  @TestMethod
  public async keepsAnOrganizationChatsOwnTeammateAsItsResponderWhateverIsSetAndGivesItToOneThatHoldsNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const carol = await host.teammates.createAsync(new TeammateCreateParams("Carol", null, provider.id, Harness.Provider, null, null));
    const chat = await host.context.database.connection.runInTransactionAsync(t => host.chats.createAsync(new ChatCreateParams(null, null, bob.id), t,
      new OrganizationChat(Resources.defaultOrganizationId, bob.id)));
    const fallback = new ChatResponder(null, new RequestedSettings("fake", "m1", null), provider.id);

    const given = await host.chats.setResponderAsync(new ChatResponderParams(chat.id, fallback, false, true));
    const feed = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    const kept: (string | undefined | null)[] = [];
    for (const params of [new ChatResponderParams(chat.id, fallback, true), new ChatResponderParams(chat.id, new ChatResponder(carol.id), true),
      new ChatResponderParams(chat.id, new ChatResponder(carol.id), false), new ChatResponderParams(chat.id, null, true)])
      kept.push((await host.chats.setResponderAsync(params)).responder?.teammateId);
    const stored = await host.chats.findAsync(chat.id);

    Assert.areEqual([bob.id, bob.id, bob.id, bob.id, bob.id, bob.id].join(","),
      [given.responder?.teammateId, ...kept, stored?.responder?.teammateId].join(","));
    Assert.areEqual(feed, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    Assert.isFalse(stored?.edited ?? true);
  }

  @TestMethod
  public async keepsAChatsTeammateAgainstAResponderThePersonDidNotChooseWithoutOneWhileTheTeammateIsInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Reviews", provider.id, Harness.Provider, null, null));
    const joined = await host.chats.createAsync(new ChatCreateParams(project.id, null));
    const outside = await host.chats.createAsync(new ChatCreateParams(project.id, null));
    const picked = await host.chats.createAsync(new ChatCreateParams(project.id, null));
    await host.chats.addMemberAsync(new ChatMemberParams(joined.id, bob.id));
    await host.chats.addMemberAsync(new ChatMemberParams(picked.id, bob.id));
    for (const chat of [joined, outside, picked])
      await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(bob.id)));
    const fallback = new ChatResponder(null, new RequestedSettings("fake", "m1", null), provider.id);
    const feed = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const kept = await host.chats.setResponderAsync(new ChatResponderParams(joined.id, fallback));
    const cleared = await host.chats.setResponderAsync(new ChatResponderParams(joined.id, null));
    const unchanged = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    const replaced = await host.chats.setResponderAsync(new ChatResponderParams(outside.id, fallback));
    const chosen = await host.chats.setResponderAsync(new ChatResponderParams(picked.id, fallback, true));

    Assert.areEqual([bob.id, bob.id, bob.id, "null", "null"].join(","), [kept.responder?.teammateId, cleared.responder?.teammateId,
      (await host.chats.findAsync(joined.id))?.responder?.teammateId, String(replaced.responder?.teammateId), String(chosen.responder?.teammateId)].join(","));
    Assert.areEqual(feed, unchanged);
    Assert.areEqual("fake", (await host.chats.findAsync(outside.id))?.responder?.requested?.kind);
  }

  @TestMethod
  public async dropsAReadingPositionAtOrAfterTheRewoundSequenceAndKeepsAnEarlierOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [rewound, kept] = [await host.createChatAsync(), await host.createChatAsync()];
    await host.readingPositions.saveAsync(new ReadingPositionSaveParams([new ChatPosition(rewound.id, "m2", 2, 0), new ChatPosition(kept.id, "m1", 1, 0)]));

    await host.chats.removeFromAsync(rewound.id, 2);
    await host.chats.removeFromAsync(kept.id, 2);

    Assert.areEqual(kept.id, (await host.readingPositions.listAsync()).map(t => t.chatId).join());
  }

  @TestMethod
  public async removesMessagesFromASequenceAndMarksTheSessionReset(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "First", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Second", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const options = [new ApprovalOption("ok", "Ok", ApprovalOutcome.Approved, ApprovalScope.Once)];
    await host.approvals.insertAsync(new Approval("apr-2", messages[3]?.id ?? "", ApprovalKind.Tool, "Bash", "Run", null, options, ApprovalStatus.Pending, null, "t", null));
    const before = (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.sequence ?? 0;

    const removed = await host.chats.removeFromAsync(chat.id, 2);
    const marked = await host.chats.setSessionResetAsync(chat.id, true);

    Assert.areEqual("2,3", removed.map(t => t.sequence).join(","));
    Assert.areEqual("First,Working", (await host.messages.listAsync(new MessageListParams(chat.id, null))).map(t => t.details[0]?.text).join(","));
    Assert.isNull(await host.approvals.findAsync("apr-2"));
    Assert.isTrue(marked.sessionReset);
    Assert.isTrue((await host.chats.findAsync(chat.id))?.sessionReset ?? false);
    const changes = await host.context.database.changeFeed.readAfterAsync(before);
    Assert.areEqual(1, changes.filter(t => t.entity === ChangeEntity.Approval && t.operation === ChangeOperation.Delete).length);
    Assert.areEqual(2, changes.filter(t => t.entity === ChangeEntity.Message && t.operation === ChangeOperation.Delete).length);
    Assert.areEqual(ChangeOperation.Update, changes.at(-1)?.operation);
    Assert.isFalse((await host.chats.setSessionResetAsync(chat.id, false)).sessionReset);
    const forked = await host.chats.setForkedSessionAsync(chat.id, new ForkedSession("fake", null, "thread-2"));
    Assert.areEqual("thread-2", forked.forkedSession?.nativeSessionId);
    Assert.areEqual("thread-2", (await host.chats.findAsync(chat.id))?.forkedSession?.nativeSessionId);
    Assert.isNull((await host.chats.setSessionResetAsync(chat.id, true)).forkedSession);
    Assert.isNull((await host.chats.setForkedSessionAsync(chat.id, null)).forkedSession);
    Assert.isFalse((await host.chats.findAsync(chat.id))?.sessionReset ?? true);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.removeFromAsync("nope", 0), ServiceException)).info.name);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.setSessionResetAsync("nope", true), ServiceException)).info.name);
  }

  @TestMethod
  public async remembersAChatsLatestGitHubAccountAnswerKeepingItsUpdatedAt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();

    const allowed = await host.chats.setGitHubAccountAnswerAsync(chat.id, "octo", true);
    const refused = await host.chats.setGitHubAccountAnswerAsync(chat.id, "octo", false);
    const saved = await host.chats.findAsync(chat.id);

    Assert.areEqual(true, allowed.gitHubAccountAnswerOf("octo"));
    Assert.areEqual(false, refused.gitHubAccountAnswerOf("octo"));
    Assert.isNotNull(saved);
    Assert.areEqual(false, saved.gitHubAccountAnswerOf("octo"));
    Assert.isNull(saved.gitHubAccountAnswerOf("hubot"));
    Assert.areEqual(chat.updatedAt, saved.updatedAt);
    const missing = await Assert.throwsAsync(() => host.chats.setGitHubAccountAnswerAsync("nope", "octo", true), ServiceException);
    Assert.areEqual(ErrorCode.NotFound, missing.info.name);
  }

  @TestMethod
  public async keepsARunsOutputPerBlockUntilARewindRemovesItsMessageOrItsChatIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, kept] = [await host.createChatAsync(), await host.createChatAsync()];
    for (const [sent, text] of [[chat, "First"], [chat, "Second"], [kept, "Other"]] as const) {
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(sent.id, text, null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
    }
    const [, first, , second] = (await host.messages.listAsync(new MessageListParams(chat.id, null))).map(t => t.id);
    const other = (await host.messages.listAsync(new MessageListParams(kept.id, null)))[1]?.id ?? "";
    const output = (text: string): JsonObject => ({ lines: [{ text }], cutLines: 0 });
    const outputs = async (chatId: string): Promise<string> => (await host.chats.listRunOutputsAsync(new ChatIdParams(chatId)))
      .map(t => `${t.messageId === first ? "first" : t.messageId === second ? "second" : t.messageId}:${t.site}:${t.block}:${JSON.stringify(t.output)}`).sort().join(" ");

    await host.chats.saveRunOutputAsync(new RunOutput(chat.id, first ?? "", "body", 0, output("$ ls")));
    await host.chats.saveRunOutputAsync(new RunOutput(chat.id, first ?? "", "body", 0, output("$ pwd")));
    await host.chats.saveRunOutputAsync(new RunOutput(chat.id, second ?? "", "body", 1, output("$ cd")));
    await host.chats.saveRunOutputAsync(new RunOutput(kept.id, other, "body", 0, output("$ echo")));
    const saved = await outputs(chat.id);
    const refusals = await Promise.all([new RunOutput(kept.id, first ?? "", "body", 0, {}), new RunOutput("gone", first ?? "", "body", 0, {})]
      .map(async t => (await Assert.throwsAsync(() => host.chats.saveRunOutputAsync(t), ServiceException)).info.name));
    await host.chats.removeFromAsync(chat.id, 2);
    const rewound = await outputs(chat.id);
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.areEqual('first:body:0:{"lines":[{"text":"$ pwd"}],"cutLines":0} second:body:1:{"lines":[{"text":"$ cd"}],"cutLines":0}', saved);
    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound].join(), refusals.join());
    Assert.areEqual('first:body:0:{"lines":[{"text":"$ pwd"}],"cutLines":0}', rewound);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => outputs(chat.id), ServiceException)).info.name);
    Assert.areEqual(`${other}:body:0:{"lines":[{"text":"$ echo"}],"cutLines":0}`, await outputs(kept.id));
    Assert.areEqual(0, (await host.context.database.connection.queryAsync(new SqlQuery("SELECT 1 AS found FROM runOutputs WHERE chatId = ?", [chat.id]))).length);
  }

  @TestMethod
  public async keepsAChatsNewestRunOutputsWithinItsCharactersDroppingTheOldestSavedAndAnyOutputLargerThanThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (const text of ["First", "Second", "Third"]) {
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
    }
    const [, first, , second, , third] = (await host.messages.listAsync(new MessageListParams(chat.id, null))).map(t => t.id);
    const names = new Map([[first, "first"], [second, "second"], [third, "third"]]);
    const save = (messageId: string | undefined, characters: number): Promise<void> =>
      host.chats.saveRunOutputAsync(new RunOutput(chat.id, messageId ?? "", "body", 0, { lines: [{ text: "x".repeat(characters) }], cutLines: 0 }));
    const kept = async (): Promise<string> => (await host.chats.listRunOutputsAsync(new ChatIdParams(chat.id))).map(t => names.get(t.messageId)).sort().join();
    const budget = 80_000;
    const large = budget * 0.4;
    using _ = new StatementTrap(host.context.database.connection, t =>
      new SqlQuery(t.text, t.parameters.map(u => u === Resources.runOutputsKeptCharacters ? budget : u)));

    await save(first, large);
    await save(second, large);
    const withinTheCap = await kept();
    await save(third, large);
    const pastTheCap = await kept();
    await save(first, large);
    const savedAgain = await kept();
    await save(third, Resources.runOutputsKeptCharacters);
    const tooLarge = await kept();

    Assert.areEqual(JSON.stringify(["first,second", "second,third", "first,third", "first"]), JSON.stringify([withinTheCap, pastTheCap, savedAgain, tooLarge]));
  }

  @TestMethod
  public async deletesAChatWithItsMessagesApprovalsAndReadingPosition(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const kept = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Hello", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const reply = (await host.messages.listAsync(new MessageListParams(chat.id, null)))[1];
    await host.approvals.insertAsync(new Approval("apr-1", reply?.id ?? "", ApprovalKind.Tool, "Bash", "Run", null, [new ApprovalOption("ok", "Ok", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null));
    await host.readingPositions.saveAsync(new ReadingPositionSaveParams([new ChatPosition(chat.id, reply?.id ?? "", 1, 0), new ChatPosition(kept.id, "m1", 0, 0)]));
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    const changes = await host.context.database.changeFeed.readAfterAsync(0);
    const deleted = changes.filter(t => t.operation === ChangeOperation.Delete && t.entity !== ChangeEntity.ChatMember);
    Assert.isNull(await host.chats.findAsync(chat.id));
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
    Assert.areEqual([kept.id].join(), (await host.readingPositions.listAsync()).map(t => t.chatId).join());
    Assert.areEqual([ChangeEntity.Approval, ChangeEntity.Message, ChangeEntity.Message, ChangeEntity.Chat].join(), deleted.map(t => t.entity).join());
    Assert.areEqual(deleted.map(t => JSON.stringify({ id: t.entityId })).join("|"), deleted.map(t => t.payload).join("|"));
    Assert.areEqual(deleted.length, changes.filter(t => deleted.some(d => d.entityId === t.entityId)).length);
    Assert.areEqual(ChangeEntity.Chat, changes.at(-1)?.entity);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.chats.deleteAsync(new ChatIdParams(chat.id)), ServiceException)).info.name);
  }

  private static createdOf(chatId: string, number: number, at: string): CreatedPullRequest {
    return new CreatedPullRequest(chatId, "github.com", "noldova-com/app", number, `b${number}`, `https://github.com/noldova-com/app/pull/${number}`, at);
  }

  @TestMethod
  public async keepsEachCreatedPullRequestOncePerChatListsThemNewestFirstAndForgetsThemWithTheirChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const kept = await host.createChatAsync();
    const first = await host.chats.recordPullRequestAsync(ChatsServiceTests.createdOf(chat.id, 7, "2026-12-11T08:00:00.000Z"), null);
    const again = await host.chats.recordPullRequestAsync(ChatsServiceTests.createdOf(chat.id, 7, "2026-12-11T09:00:00.000Z"), null);
    await host.chats.recordPullRequestAsync(ChatsServiceTests.createdOf(kept.id, 7, "2026-12-11T08:30:00.000Z"), null);
    await host.chats.recordPullRequestAsync(ChatsServiceTests.createdOf(chat.id, 8, "2026-12-11T10:00:00.000Z"), null);
    const listed = (await host.chats.listPullRequestsAsync()).pullRequests.map(t => `${t.chatId === chat.id ? "chat" : "kept"}#${t.number}@${t.createdAt}`);
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.isTrue(first);
    Assert.isFalse(again);
    Assert.areEqual(["chat#8@2026-12-11T10:00:00.000Z", "kept#7@2026-12-11T08:30:00.000Z", "chat#7@2026-12-11T08:00:00.000Z"].join(), listed.join());
    Assert.areEqual([kept.id].join(), (await host.chats.listPullRequestsAsync()).pullRequests.map(t => t.chatId).join());
  }

  @TestMethod
  public async givesAPullRequestToTheTeammateWhoseToolOpenedItAndNotToAnotherOfTheSameChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [bob, alice] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Alice")];

    await Promise.all([host.chats.recordPullRequestAsync(ChatsServiceTests.createdOf(chat.id, 7, "2026-12-11T08:00:00.000Z"), bob.id),
      host.chats.recordPullRequestAsync(ChatsServiceTests.createdOf(chat.id, 8, "2026-12-11T08:00:00.000Z"), alice.id)]);

    const numbers = await Promise.all([bob, alice].map(async t => (await host.context.branchPushes.listOfTeammateAsync(t.id)).map(p => p.head.number).join("+")));
    Assert.areEqual("7,8", numbers.join());
  }

  @TestMethod
  public async searchesTitlesAndMessageTexts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const login = await host.createChatAsync(project, "Login flow");
    const tests = await host.createChatAsync(project, "Tests");
    const notes = await host.createChatAsync(project, "Notes 100%");
    const text = (id: string, chatId: string, sequence: number, content: string, at: string): Message => {
      const detail = new MessageDetail(0, DetailKind.Text, content, null, at);
      return new Message(id, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed, [detail], null, at, null, at);
    };
    const first = "Please fix the LOGIN page as we discussed earlier today.\nIt shows a blank form after the redirect and the tests fail.";
    await host.messages.insertAsync(text("m1", tests.id, 0, first, "t1"));
    await host.messages.insertAsync(text("m2", tests.id, 1, "The login test still fails; the second message about login is the latest.", "t2"));
    await host.messages.insertAsync(text("m3", notes.id, 0, "Coverage stays at 100% after the change.", "t3"));
    await host.messages.insertAsync(text("m4", login.id, 0, "x".repeat(200) + " login " + "y".repeat(200), "t4"));
    await host.messages.insertAsync(text("m5", notes.id, 1, "z".repeat(200) + " needle " + "w".repeat(200), "t5"));
    const search = async (query: string, limit: number = 10): Promise<readonly ChatSearchHit[]> =>
      (await host.chats.searchAsync(new ChatSearchParams(query, limit))).hits;

    const byLogin = await search("login");
    Assert.areEqual(2, byLogin.length);
    Assert.areEqual(1, byLogin.filter(t => t.chatId === login.id).length);
    Assert.isNull(byLogin.find(t => t.chatId === login.id)?.messageId);
    Assert.areEqual("Login flow", byLogin.find(t => t.chatId === login.id)?.snippet);
    const inTests = byLogin.find(t => t.chatId === tests.id);
    Assert.areEqual("m2", inTests?.messageId);
    Assert.areEqual("Tests", inTests?.title);
    Assert.areEqual(project.id, inTests?.projectId);
    Assert.isTrue(inTests?.snippet.startsWith("The login test still fails") ?? false);
    Assert.areEqual(1, (await search("login", 1)).length);

    const tail = await search("blank form");
    Assert.areEqual("m1", tail[0]?.messageId);
    Assert.isTrue(tail[0]?.snippet.startsWith("…") ?? false);
    Assert.isTrue(tail[0]?.snippet.includes("blank form after the redirect") ?? false);
    Assert.isFalse(tail[0]?.snippet.includes("\n") ?? true);

    const deep = await search("needle");
    Assert.areEqual("m5", deep[0]?.messageId);
    Assert.isTrue(deep[0]?.snippet.startsWith("…") ?? false);
    Assert.isTrue(deep[0]?.snippet.endsWith("…") ?? false);
    Assert.isTrue(deep[0]?.snippet.includes(" needle ") ?? false);
    Assert.isTrue((deep[0]?.snippet.length ?? 0) <= 122);

    Assert.areEqual("m5", (await search("NE"))[0]?.messageId);
    Assert.areEqual(1, (await search("100%")).length);
    Assert.areEqual(notes.id, (await search("100%"))[0]?.chatId);
    Assert.areEqual(0, (await search("100_")).length);
    Assert.areEqual(0, (await search("nothing here")).length);
    Assert.areEqual(0, (await search("_")).length);
  }

  @TestMethod
  public async findsTheLatestChatsOrThoseWhoseTitleHoldsTheTextEachWithItsTeammatesAndCountsThemAll(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const builder = await host.teammates.createAsync(new TeammateCreateParams("Builder", null, provider.id, Harness.Provider, null, null));
    const reviewer = await host.teammates.createAsync(new TeammateCreateParams("Reviewer", null, provider.id, Harness.Provider, null, null));
    const project = await host.openProjectAsync();
    const freezes = await host.createChatAsync(project, "Terminal tab freezes on Windows");
    const perTeammate = await host.createChatAsync(project, "Open a terminal per teammate");
    const login = await host.createChatAsync(project, "Review the login flow");
    await host.chats.addMemberAsync(new ChatMemberParams(freezes.id, builder.id));
    await host.chats.addMemberAsync(new ChatMemberParams(freezes.id, reviewer.id));
    await host.chats.addMemberAsync(new ChatMemberParams(perTeammate.id, builder.id));
    const find = async (query: string, limit: number): Promise<string> => {
      const result = await host.chats.findChatsAsync(new ChatFindParams(query, limit));
      return `${result.total}:${result.hits.map(t => `${t.title}[${t.teammateNames.join(",")}]${t.projectId === project.id ? "" : "!"}`).join("|")}`;
    };

    const latest = await find(" ", 2);
    const matched = await find("TERM", 10);
    const none = await find("nothing here", 10);
    await host.chats.deleteAsync(new ChatIdParams(freezes.id));

    Assert.areEqual("3:Review the login flow[]|Open a terminal per teammate[Builder]", latest);
    Assert.areEqual("2:Open a terminal per teammate[Builder]|Terminal tab freezes on Windows[Builder,Reviewer]", matched);
    Assert.areEqual("0:", none);
    Assert.areEqual("1:Open a terminal per teammate[Builder]", await find("term", 10));
    Assert.areEqual(login.id, (await host.chats.findChatsAsync(new ChatFindParams("", 1))).hits[0]?.chatId);
  }

  @TestMethod
  public async searchesMessageTextThroughItsIndexKeptInStepWithEachInsertUpdateAndDelete(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project, "Fix toMiles in distance.js");
    const other = await host.createChatAsync(project, "Notes");
    const detail = (content: string, at: string): MessageDetail => new MessageDetail(0, DetailKind.Text, content, null, at);
    const asked = new Message("m1", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [detail("Open a terminal per teammate", "t1")], null, "t1", null,
      "t1");
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const answered = new Message("m2", chat.id, 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
      [detail("The terminal opens in the project folder.", "t2"), new MessageDetail(1, DetailKind.Reasoning, "thinking about a terminus", null, "t2")],
      provenance, "t2", "t2", "t2", [], "builder", "Builder");
    await host.messages.insertAsync(asked);
    await host.messages.insertAsync(answered);
    await host.messages.insertAsync(new Message("m3", other.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [detail("She said \"run it\" twice", "t3")], null, "t3",
      null, "t3", [], null, null, [], new MessageSender(chat.id, null, "TeamRun")));
    await host.messages.insertAsync(new Message("m4", other.id, 1, MessageAuthor.Provider, "m3", MessageStatus.Completed, [detail("Tunnels dug", "t4")],
      new Provenance("prv-1", new RequestedSettings("fake", null, null), new ObservedSettings("codex", null, null, null), null, false), "t4", "t4", "t4"));
    const search = async (query: string, limit: number = 10): Promise<string> => {
      const result = await host.chats.searchMessagesAsync(new ChatSearchParams(query, limit));
      return `${result.total}:${result.hits.map(t => t.messageId).join(",")}`;
    };
    const first = async (query: string): Promise<MessageSearchHit | undefined> => (await host.chats.searchMessagesAsync(new ChatSearchParams(query, 10))).hits[0];

    Assert.areEqual(JSON.stringify(["2:m2,m1", "2:m2,m1", "2:m2", "2:m2,m1", "0:", "1:m3", "0:"]), JSON.stringify([await search("term"), await search(" TERMINAL "),
      await search("term", 1), await search("te"), await search("terminus"), await search("\"run it\""), await search("folder!")]));
    Assert.areEqual(JSON.stringify([chat.id, project.id, "Fix toMiles in distance.js", 1, "Builder", "The terminal opens in the project folder.", "t2"]),
      JSON.stringify([(await first("terminal"))?.chatId, (await first("terminal"))?.projectId, (await first("terminal"))?.chatTitle, (await first("terminal"))?.sequence, (await first("terminal"))?.teammateName,
        (await first("terminal"))?.snippet, (await first("terminal"))?.createdAt]));
    Assert.isNull((await first("per teammate"))?.teammateName ?? null);
    const authorOf = async (query: string): Promise<string> => {
      const hit = await first(query);
      return [hit?.author, hit?.senderName, hit?.teammateName, hit?.providerId, hit?.providerKind].map(String).join("|");
    };
    Assert.areEqual(JSON.stringify(["Provider|null|Builder|null|fake", "User|null|null|null|null", "User|TeamRun|null|null|null", "Provider|null|null|prv-1|codex"]),
      JSON.stringify([await authorOf("terminal"), await authorOf("per teammate"), await authorOf("\"run it\""), await authorOf("tunnels")]));

    await host.messages.updateAsync(asked.withDetails([detail("Run node --test in a terminal first", "t1")]));
    const updated = [await search("per teammate"), await search("node --test")];
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.areEqual(JSON.stringify(["0:", "1:m1", "0:"]), JSON.stringify([...updated, await search("terminal")]));
  }

  @TestMethod
  public async saysSearchIsNotReadyWhileItsIndexIsOwedHasTheReclaimMakeItAgainOnceAndThenFindsTheMessages(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Tunnels");
    await host.messages.insertAsync(new Message("m1", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Digging a tunnel", null, "t1")], null, "t1", null, "t1"));
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("DELETE FROM messageText"));
    await connection.queryAsync(new SqlQuery(Resources.oweIndex));
    const trap = new StatementTrap(connection);

    const first = Assert.throwsAsync(() => host.chats.searchMessagesAsync(new ChatSearchParams("tunnel", 10)), ServiceException);
    const second = Assert.throwsAsync(() => host.chats.searchMessagesAsync(new ChatSearchParams("tu", 10)), ServiceException);
    const third = Assert.throwsAsync(() => host.chats.searchAsync(new ChatSearchParams("tunnel", 10)), ServiceException);
    const refused = await Promise.all([first, second, third]);
    await host.context.whenReclaimedAsync();
    trap[Symbol.dispose]();
    const found = await host.chats.searchMessagesAsync(new ChatSearchParams("tunnel", 10));

    const expected = `${ErrorCode.Unavailable} ${Resources.searchNotReady}`;
    Assert.areEqual([expected, expected, expected].join("|"), refused.map(t => `${t.info.name} ${t.message}`).join("|"));
    Assert.areEqual(1, trap.count(Resources.clearMessageTextRange));
    Assert.areEqual("m1", found.hits.map(t => t.messageId).join(","));
  }

  @TestMethod
  public async indexesAReplyOnceItSettlesLeavingTheIndexAloneWhileItStreamsAndDroppingItWhenItReopens(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Tunnels");
    const detail = (content: string): MessageDetail => new MessageDetail(0, DetailKind.Text, content, null, "t1");
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message("m1", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, [detail("Digging")], provenance, "t1", "t1", null);
    const indexed = async (): Promise<number> => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messageText", [])))
      .reduce((total, t) => total + t.readInteger("count"), 0);
    const found = async (): Promise<number> => (await host.chats.searchMessagesAsync(new ChatSearchParams("tunnel", 10))).total;
    const streaming = reply.withDetails([detail("Digging a tunnel")]);

    await host.messages.insertAsync(reply);
    await host.messages.updateAsync(streaming);
    const whileStreaming = [await indexed(), await found()];
    await host.messages.updateAsync(streaming.withStatus(MessageStatus.Completed, "t2"));
    const settled = [await indexed(), await found()];
    await host.messages.updateAsync(streaming.withStatus(MessageStatus.Running, null));

    Assert.areEqual(JSON.stringify([[0, 0], [1, 1], [0, 0]]), JSON.stringify([whileStreaming, settled, [await indexed(), await found()]]));
  }

  @TestMethod
  public async findsTheLastSavedMessagesFirstWhateverTheirTimeAndCountsAtMostAThousand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Tunnels");
    const message = (id: string, sequence: number, text: string, at: string): Message => new Message(id, chat.id, sequence, MessageAuthor.User, null,
      MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, text, null, at)], null, at, null, at);
    const search = async (query: string): Promise<string> => {
      const result = await host.chats.searchMessagesAsync(new ChatSearchParams(query, 3));
      return `${result.total}:${result.capped}:${result.hits.map(t => t.messageId).join(",")}`;
    };
    await host.messages.insertAsync(message("later", 0, "a tunnel dug later", "2026-11-02T00:00:00.000Z"));
    await host.messages.insertAsync(message("earlier", 1, "a tunnel dug earlier", "2026-11-01T00:00:00.000Z"));
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (let i = 0; i < 999; i++)
        await host.messages.insertAsync(message(`many${i}`, i + 2, "many shafts", "2026-11-03T00:00:00.000Z"), transaction);
    });
    const belowTheCap = await search("shafts");
    await host.messages.insertAsync(message("last", 1001, "the last of many shafts", "2026-11-03T00:00:00.000Z"));
    const atTheCap = await search("shafts");
    await host.messages.insertAsync(message("over", 1002, "one shaft too many shafts", "2026-11-03T00:00:00.000Z"));

    Assert.areEqual(JSON.stringify(["2:false:earlier,later", "999:false:many998,many997,many996", "1000:false:last,many998,many997", "1000:true:over,last,many998",
      "1000:true:over,last,many998"]), JSON.stringify([await search("tunnel"), belowTheCap, atTheCap, await search("shafts"), await search("ft")]));
  }

  @TestMethod
  public async saysWhetherAFoundChatAndAFoundMessagesChatAreArchived(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chats = [await host.createChatAsync(project, "Tunnel plans"), await host.createChatAsync(project, "Tunnel costs")];
    for (const [i, chat] of chats.entries())
      await host.messages.insertAsync(new Message(`m${i}`, chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "a tunnel", null, "t1")], null, "t1", null, "t1"));
    const found = async (): Promise<string> => {
      const titles = (await host.chats.findChatsAsync(new ChatFindParams("tunnel", 5))).hits.map(t => [t.chatId, t.isArchived] as const);
      const messages = (await host.chats.searchMessagesAsync(new ChatSearchParams("tunnel", 5))).hits.map(t => [t.chatId, t.isArchived] as const);
      return [titles, messages].map(t => chats.map(u => t.find(([id]) => id === u.id)?.[1]).join()).join(" ");
    };

    const before = await found();
    await host.chats.archiveAsync(chats[0]?.id ?? "");
    const archived = await found();
    await host.chats.unarchiveAsync(chats[0]?.id ?? "");

    Assert.areEqual("false,false false,false|true,false true,false|false,false false,false", [before, archived, await found()].join("|"));
  }

  @TestMethod
  public async findsATextShorterThanATrigramAnywhereInEachMessageWhateverItsCaseSoALongerTextNeverFindsMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Doors");
    const texts = ["Open the door", "OPERA tickets", "Привет, мир", "a*b?c[d]", "Hope", "Gate 42, Straße"];
    for (const [i, text] of texts.entries())
      await host.messages.insertAsync(new Message(`m${i + 1}`, chat.id, i, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, text, null, `t${i + 1}`)], null, `t${i + 1}`, null, `t${i + 1}`));
    const search = async (query: string): Promise<string> => {
      const result = await host.chats.searchMessagesAsync(new ChatSearchParams(query, 10));
      return `${result.total}:${result.capped}:${result.hits.map(t => t.messageId).join(",")}`;
    };
    const growing = await Promise.all(["o", "op", "ope", "open"].map(async t => (await host.chats.searchMessagesAsync(new ChatSearchParams(t, 10))).total));

    Assert.areEqual(JSON.stringify(["3:false:m5,m2,m1", "3:false:m5,m2,m1", "3:false:m5,m2,m1", "1:false:m1", "1:false:m3", "1:false:m3", "1:false:m4", "1:false:m4",
      "1:false:m4", "0:false:", "1:false:m6", "1:false:m6", "Hope"]), JSON.stringify([await search("O"), await search("oP"), await search("OPE"), await search("open"), await search("пр"),
      await search("ПРИ"), await search("*"), await search("?c"), await search("[d"), await search("x"), await search("42"), await search("ßE"),
      (await host.chats.searchMessagesAsync(new ChatSearchParams("op", 10))).hits[0]?.snippet]));
    Assert.areEqual(JSON.stringify([3, 3, 3, 1]), JSON.stringify(growing));
  }

  @TestMethod
  public async readsAtMostTheLastTwoThousandIndexRowsForAShortTextAndSaysThatItStoppedOnceOlderOnesGoUnread(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Fillers");
    const message = (id: string, sequence: number, text: string): Message => new Message(id, chat.id, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t1")], null, "t1", null, "t1");
    const search = async (query: string): Promise<string> => {
      const result = await host.chats.searchMessagesAsync(new ChatSearchParams(query, 10));
      return `${result.total}:${result.capped}:${result.hits.map(t => t.messageId).join(",")}`;
    };
    await host.messages.insertAsync(message("old", 0, "qzx is the oldest"));
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (let i = 1; i < Resources.shortSearchRows; i++)
        await host.messages.insertAsync(message(`filler${i}`, i, "plain words"), transaction);
    });
    const atTheBound = await search("qz");
    await host.messages.insertAsync(message("newest", Resources.shortSearchRows, "plain words"));

    const unread = await search("qz");
    await host.messages.insertAsync(message("found", Resources.shortSearchRows + 1, "qz once more"));

    Assert.areEqual(JSON.stringify([2000, "1:false:old", "0:true:", "1:true:found", "1:false:old"]),
      JSON.stringify([Resources.shortSearchRows, atTheBound, unread, await search("qz"), await search("qzx")]));
  }

  @TestMethod
  public async foldsAShortTextsCaseAsTheIndexDoesSoAFinalSigmaTheMicroSignTheSharpSOrATitlecaseDigraphFindsWhatALongerTextFinds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Greek");
    const texts = ["λόγος", "took 5 μsec", "GROẞE", "ǅep", "ᾈδη"];
    for (const [i, text] of texts.entries())
      await host.messages.insertAsync(new Message(`m${i + 1}`, chat.id, i, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, text, null, "t1")], null, "t1", null, "t1"));
    const found = async (query: string): Promise<string> => (await host.chats.searchMessagesAsync(new ChatSearchParams(query, 10))).hits.map(t => t.messageId).join(",");

    Assert.areEqual(JSON.stringify(["m1", "m1", "m1", "m1", "m2", "m2", "m2", "m2", "m3", "m3", "m4", "m4", "m5"]),
      JSON.stringify(await Promise.all(["Σ", "ΟΣ", "ΓΟΣ", "ΌΓΟΣ", "µ", "µs", "µse", "µsec", "ß", "ße", "ǆ", "ǆe", "ᾀ"].map(found))));
  }

  @TestMethod
  public async centersTheSnippetOnTheMatchWhateverItsCaseOrSpacing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Seasons");
    const text = "İstanbul opens the long first sentence, which pushes the match past the lead. Été  arrives with  the heat, and the terminal stays open all afternoon "
      + "while the build runs and the tests settle into green at last.";
    await host.messages.insertAsync(new Message("m1", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, text, null, "t1")], null,
      "t1", null, "t1"));
    const snippet = async (query: string): Promise<string | undefined> => (await host.chats.searchMessagesAsync(new ChatSearchParams(query, 10))).hits[0]?.snippet;

    Assert.areEqual(JSON.stringify(["…, which pushes the match past the lead. Été arrives with the heat, and the terminal stays open all afternoon while the b…",
      "…es the match past the lead. Été arrives with the heat, and the terminal stays open all afternoon while the build runs an…"]),
      JSON.stringify([await snippet("été"), await snippet("with  the")]));
  }

  @TestMethod
  public async createsAChatWithoutAProjectInAnEmptyFolderOfItsOwnBeforeAnyTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const inProject = await host.createChatAsync(project);

    const chat = await host.chats.createAsync(new ChatCreateParams(null, "Scratch"));

    Assert.isNull(chat.projectId);
    Assert.areEqual(join(host.directory.path, "chats", chat.id), chat.folder);
    Assert.isTrue(existsSync(join(ChatsServiceTests.folderOf(chat), ".git", "HEAD")));
    Assert.areEqual(0, await host.chats.countFolderFilesAsync(new ChatIdParams(chat.id)));
    Assert.isNull(inProject.folder);
    Assert.areEqual(chat.id, (await host.chats.listAsync(new ChatListParams(null))).map(t => t.id).join(","));
    Assert.areEqual(chat.id, (await host.chats.listEmptyAsync(new ChatListParams(null))).map(t => t.id).join(","));
    Assert.areEqual(inProject.id, (await host.chats.listAsync(new ChatListParams(project.id))).map(t => t.id).join(","));
    Assert.areEqual(chat.folder, (await host.chats.findAsync(chat.id))?.folder);
  }

  @TestMethod
  public async keepsAChatWithoutAProjectAndItsFolderThroughARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.context[Symbol.asyncDispose]();

    await using reopened = await TestDatabase.openAsync(host.directory.path);
    const record = (await reopened.database.connection.queryAsync(new SqlQuery("SELECT projectId, json FROM chats")))[0];

    Assert.isNull(record?.readNullableString("projectId"));
    Assert.areEqual(chat.folder, Chat.fromJson(JsonReader.parse(record?.readString("json") ?? String.empty).toJson()).folder);
    Assert.isNotNull(reopened.chatFolders.find(chat.id));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async answersTheFolderItKeepsForAChatApartFromTheOneTheChatWorksIn(isPlaced: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const shared = ChatsServiceTests.folder(join(host.directory.path, "shared"), {});
    const site = ChatsServiceTests.folder(join(host.directory.path, "site"), {});
    const organization = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Context", shared));
    const created = await host.chats.createAsync(new ChatCreateParams(null, null, null,
      isPlaced ? new ChatPlace(organization.id, OrganizationParent.department("design")) : null));
    const own = join(host.directory.path, "chats", created.id);
    const project = await host.openProjectAsync("repo");

    const attached = await ChatsServiceTests.attachAsync(host, created.id, site);
    const listedAttached = await host.chats.findAsync(created.id);
    const detached = await host.chats.detachFolderAsync(new ChatFolderAttachParams(created.id, site));
    const [listed] = await host.chats.listAsync(new ChatListParams(null));
    const moved = await host.chats.moveAsync(new ChatMoveParams(created.id, project.id));

    Assert.areEqual([own, own, own, own, own].join(), [created, attached, listedAttached, detached, listed].map(t => t?.ownFolder).join());
    Assert.areEqual([own, site, site, isPlaced ? shared : own, own].join(), [created, attached, listedAttached, detached, listed].map(t => t?.folder).join());
    Assert.isNull(moved.ownFolder);
    Assert.isNull((await host.chats.findAsync(created.id))?.ownFolder);
  }

  @TestMethod
  public async givesAChatWithoutAProjectTheFolderOfItsIdInTodaysDataFolderWhateverPathItWasStoredWith(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const stale = chat.withFolder(join(host.directory.path, "moved", "chats", chat.id));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chats SET json = ? WHERE id = ?", [JSON.stringify(stale.toJson()), chat.id]));

    Assert.areEqual(join(host.directory.path, "chats", chat.id), (await host.chats.findAsync(chat.id))?.folder);
    Assert.areEqual(chat.folder, (await host.chats.listAsync(new ChatListParams(null)))[0]?.folder);
  }

  @TestMethod
  public async renamesAChatWithoutAProjectAndKeepsItWithoutOneInItsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);

    const renamed = await host.chats.renameAsync(new ChatRenameParams(chat.id, "Scratch"));

    Assert.areEqual(`Scratch null ${folder}`, `${renamed.title} ${renamed.projectId} ${renamed.folder}`);
    Assert.areEqual("Scratch", (await host.chats.listAsync(new ChatListParams(null))).map(t => t.title).join());
    Assert.areEqual(folder, (await host.chats.findAsync(chat.id))?.folder);
    Assert.isTrue(existsSync(join(folder, ".git", "HEAD")));
  }

  @TestMethod
  public async movesAChatIntoAProjectCopyingItsFilesSoTheNextTurnRunsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    mkdirSync(join(ChatsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "src", "main.ts"), "code");

    const moved = Chat.fromJson(await ChatsServiceTests.succeedAsync(host, MethodName.ChatMove,
      new ChatMoveParams(chat.id, project.id).toJson()));
    await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, chat.id, "Next"));
    await host.engine.waitForIdle();

    Assert.areEqual(project.id, moved.projectId);
    Assert.isNull(moved.folder);
    Assert.areEqual("code", readFileSync(join(project.rootPath, "src", "main.ts"), "utf8"));
    Assert.isFalse(existsSync(join(project.rootPath, ".git")));
    Assert.isFalse(existsSync(ChatsServiceTests.folderOf(chat)));
    Assert.areEqual(`${chat.id} ${chat.folder}`, `${host.checkpoints.deletes[0]?.folder.identity} ${host.checkpoints.deletes[0]?.folder.path}`);
    Assert.areEqual(project.rootPath, host.adapter.requests[0]?.workingDirectory);
    Assert.areEqual(0, await host.chats.countFolderFilesAsync(new ChatIdParams(chat.id)));
  }

  @TestMethod
  public async refusesTheWholeMoveWhenTheProjectHoldsAFileOfTheSameNameAndKeepsTheChatWhereItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    writeFileSync(join(project.rootPath, "a.txt"), "theirs");
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "a.txt"), "ours");
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "b.txt"), "ours");

    const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson()));

    Assert.areEqual(ErrorCode.Conflict, refused.info?.name);
    Assert.areEqual("a.txt", refused.info?.arguments.join(","));
    Assert.areEqual("theirs", readFileSync(join(project.rootPath, "a.txt"), "utf8"));
    Assert.isFalse(existsSync(join(project.rootPath, "b.txt")));
    Assert.isNull((await host.chats.findAsync(chat.id))?.projectId);
    Assert.areEqual(2, await host.chats.countFolderFilesAsync(new ChatIdParams(chat.id)));
    Assert.areEqual(0, host.checkpoints.deletes.length);
  }

  @TestMethod
  public async answersOtherRequestsDuringAMovesCopyAndRefusesAnotherMoveOrADeleteOfThatChatUntilItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const other = await host.openProjectAsync("beta");
    mkdirSync(project.rootPath, { recursive: true });
    mkdirSync(other.rootPath, { recursive: true });
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "a.txt"), "ours");
    using copy = ChatsServiceTests.holdCopy(join(project.rootPath, "a.txt"));

    const moving = host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson()));
    await copy.reached;
    const listed = await ChatsServiceTests.listAsync(host, MethodName.ChatList);
    const movedElsewhere = await host.dispatcher.dispatch(new Request("r2", MethodName.ChatMove, new ChatMoveParams(chat.id, other.id).toJson()));
    const deleted = await host.dispatcher.dispatch(new Request("r3", MethodName.ChatDelete, new ChatIdParams(chat.id).toJson()));
    copy.release();
    const moved = await moving;

    Assert.areEqual(chat.id, listed.map(t => t.id).join(","));
    Assert.areEqual(`${ErrorCode.Conflict} ${ErrorCode.Conflict}`, `${movedElsewhere.info?.name} ${deleted.info?.name}`);
    Assert.isFalse(moved.hasErrors);
    Assert.areEqual(project.id, (await host.chats.findAsync(chat.id))?.projectId);
    Assert.areEqual("ours", readFileSync(join(project.rootPath, "a.txt"), "utf8"));
    Assert.areEqual(0, readdirSync(other.rootPath).length);
  }

  @TestMethod
  public async removesWhatTheCopyMadeAndLeavesTheChatWhereItWasWhenTheProjectIsForgottenDuringTheCopy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    writeFileSync(join(project.rootPath, "kept.txt"), "theirs");
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "a.txt"), "ours");
    mkdirSync(join(ChatsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "src", "b.txt"), "ours");
    using copy = ChatsServiceTests.holdCopy(join(project.rootPath, "src", "b.txt"));

    const moving = host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson()));
    await copy.reached;
    const copiedBefore = readdirSync(project.rootPath).sort().join(",");
    await ChatsServiceTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());
    copy.release();
    const refused = await moving;

    copy[Symbol.dispose]();
    const other = await host.openProjectAsync("beta");
    mkdirSync(other.rootPath, { recursive: true });
    const counted = await host.chats.countFolderFilesAsync(new ChatIdParams(chat.id));
    const deletes = host.checkpoints.deletes.map(t => t.folder.identity).join(",");
    const moved = Chat.fromJson(await ChatsServiceTests.succeedAsync(host, MethodName.ChatMove, new ChatMoveParams(chat.id, other.id).toJson()));

    Assert.areEqual("a.txt,kept.txt,src", copiedBefore);
    Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    Assert.areEqual("kept.txt", readdirSync(project.rootPath).join(","));
    Assert.areEqual(`2 ${project.id} ${other.id}`, `${counted} ${deletes} ${moved.projectId}`);
    Assert.areEqual("ours", readFileSync(join(other.rootPath, "src", "b.txt"), "utf8"));
    host.context.projectActivity.requireIdle(project.rootPath);
  }

  @TestMethod
  public async removesWhatACopyThatFailedMadeSoAnotherMoveOfTheChatSucceeds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    writeFileSync(join(project.rootPath, "kept.txt"), "theirs");
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "a.txt"), "ours");
    mkdirSync(join(ChatsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "src", "b.txt"), "ours");
    const refused = await ChatsServiceTests.withFailingCopy(join(project.rootPath, "src", "b.txt"),
      () => host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson())));
    const left = readdirSync(project.rootPath).join(",");
    const unchanged = (await host.chats.findAsync(chat.id))?.projectId ?? null;

    const moved = Chat.fromJson(await ChatsServiceTests.succeedAsync(host, MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson()));

    Assert.areEqual(`${ErrorCode.Internal} ENOSPC: no space left on device`, `${refused.info?.name} ${refused.info?.message}`);
    Assert.areEqual("kept.txt", left);
    Assert.isNull(unchanged);
    Assert.areEqual(project.id, moved.projectId);
    Assert.areEqual("ours", readFileSync(join(project.rootPath, "src", "b.txt"), "utf8"));
    Assert.areEqual("", host.log.lines.join("\n"));
  }

  @TestMethod
  public async removesTheCopiesWhenAReplyOpenedInTheChatDuringTheCopyAndLogsOneItCouldntRemove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "a.txt"), "ours");
    mkdirSync(join(ChatsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "src", "b.txt"), "ours");
    const stuck = join(project.rootPath, "a.txt");
    using copy = ChatsServiceTests.holdCopy(join(project.rootPath, "src", "b.txt"));
    using removal = ChatsServiceTests.failRemoval(stuck);

    const moving = host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson()));
    await copy.reached;
    await host.messages.insertAsync(new Message("m1", chat.id, 0, MessageAuthor.User, null, MessageStatus.Running, [], null, new Date().toISOString(), null, null));
    copy.release();
    const refused = await moving;
    removal[Symbol.dispose]();

    Assert.areEqual(ErrorCode.Conflict, refused.info?.name);
    Assert.areEqual("a.txt", readdirSync(project.rootPath).join(","));
    Assert.isNull((await host.chats.findAsync(chat.id))?.projectId);
    Assert.areEqual(Resources.formatMoveCopiesKept(chat.id, [stuck]), host.log.lines.join("\n"));
  }

  @TestMethod
  public async refusesAMoveOrADeleteWhileAReplyRunsInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "a.txt"), "ours");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(await ChatsServiceTests.paramsAsync(host, chat.id, "Wait"));
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.adapter.requested(1);
    try {
      const move = await Assert.throwsAsync(() => host.chats.moveAsync(new ChatMoveParams(chat.id, project.id)), ServiceException);
      const deletion = await Assert.throwsAsync(() => host.chats.deleteAsync(new ChatIdParams(chat.id)), ServiceException);

      Assert.areEqual(`${ErrorCode.Conflict} ${ErrorCode.Conflict}`, `${move.info.name} ${deletion.info.name}`);
      Assert.isFalse(existsSync(join(project.rootPath, "a.txt")));
      Assert.isTrue(existsSync(join(ChatsServiceTests.folderOf(chat), "a.txt")));
    }
    finally {
      await host.engine.cancelAsync(new MessageIdParams(reply.id));
      await host.engine.waitForIdle();
    }
  }

  @TestMethod
  public async countsTheFilesOfAChatsFolderAndNoneForAChatInAProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "a.txt"), "a");
    mkdirSync(join(ChatsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ChatsServiceTests.folderOf(chat), "src", "b.txt"), "b");

    const count = await ChatsServiceTests.succeedAsync(host, MethodName.ChatFolderCount, new ChatIdParams(chat.id).toJson());
    const none = await ChatsServiceTests.succeedAsync(host, MethodName.ChatFolderCount, new ChatIdParams((await host.createChatAsync()).id).toJson());
    const missing = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatFolderCount, new ChatIdParams("missing").toJson()));

    Assert.areEqual("2 0", `${String(count)} ${String(none)}`);
    Assert.areEqual(ErrorCode.NotFound, missing.info?.name);
  }

  @TestMethod
  public async listsTheChatsWithoutAProjectThroughTheDispatcher(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.createChatAsync();

    const listed = await ChatsServiceTests.listAsync(host, MethodName.ChatList);
    const empty = await ChatsServiceTests.listAsync(host, MethodName.ChatListEmpty);

    Assert.areEqual(chat.id, listed.map(t => t.id).join(","));
    Assert.areEqual(chat.id, empty.map(t => t.id).join(","));
  }

  private static async lastChangeAsync(host: CoreHost): Promise<number> {
    return (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.sequence ?? 0;
  }

  private static async chatAsync(host: CoreHost, id: string): Promise<Chat> {
    const found = await host.chats.findAsync(id);
    Assert.isNotNull(found);
    return found;
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static folderOf(chat: Chat): string {
    const folder = chat.folder;
    Assert.isNotNull(folder);
    return folder;
  }

  private static async listAsync(host: CoreHost, method: MethodName): Promise<readonly Chat[]> {
    const listed = await ChatsServiceTests.succeedAsync(host, method, new ChatListParams(null).toJson());
    return JsonReader.fromValue({ chats: listed }).readObjectArray("chats").map(t => Chat.fromJson(t.toJson()));
  }

  private static holdCopy(path: string): HeldCopy {
    const original = fs.promises.cp;
    const held = new HeldCopy(path, () => {
      copy.mock.restore();
      syncBuiltinESMExports();
    });
    const copy = mock.method(fs.promises, "cp", async (source: string | URL, destination: string | URL, options?: CopyOptions): Promise<void> => {
      await held.passAsync(destination);
      await original(source, destination, options);
    });
    syncBuiltinESMExports();
    return held;
  }

  private static async withFailingCopy<T>(path: string, action: () => Promise<T>): Promise<T> {
    const full = new CodedError("ENOSPC: no space left on device", "ENOSPC");
    const original = fs.promises.cp;
    const copy = mock.method(fs.promises, "cp", (source: string | URL, destination: string | URL, options?: CopyOptions): Promise<void> =>
      destination === path ? Promise.reject(full) : original(source, destination, options));
    syncBuiltinESMExports();
    try {
      return await action();
    }
    finally {
      copy.mock.restore();
      syncBuiltinESMExports();
    }
  }

  private static failRemoval(path: string): DisposableStack {
    const original = fs.promises.rm;
    const remove = mock.method(fs.promises, "rm", (target: PathLike, options?: RmOptions): Promise<void> =>
      target === path ? Promise.reject(new BusyFileError("EBUSY: resource busy or locked", null)) : original(target, options));
    syncBuiltinESMExports();
    const restored = new DisposableStack();
    restored.defer(() => {
      remove.mock.restore();
      syncBuiltinESMExports();
    });
    return restored;
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }

  private static folder(path: string, files: Readonly<Record<string, string>>): string {
    mkdirSync(path, { recursive: true });
    for (const [name, content] of Object.entries(files))
      writeFileSync(join(path, name), content);
    return path;
  }

  private static async attachAsync(host: CoreHost, chatId: string, folder: string): Promise<Chat> {
    return Chat.fromJson(await ChatsServiceTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chatId, folder).toJson()));
  }

  private static async afterRewindAsync<T>(host: CoreHost, root: string, actAsync: () => Promise<T>): Promise<T> {
    const activity = host.context.projectActivity;
    const rewind = activity.enter(root);
    const original = activity.whenReleasedAsync.bind(activity);
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      ChangeSignal.notify();
      return original();
    });
    try {
      const acting = actAsync();
      await host.until("the wait for the rewind", () => waits.mock.callCount() > 0);
      activity.leave(rewind);
      return await acting;
    }
    finally {
      activity.leave(rewind);
      waits.mock.restore();
    }
  }

  private static async partAsync(host: CoreHost, params: ChatListPartParams): Promise<ChatListPart> {
    return ChatListPart.fromJson(await ChatsServiceTests.succeedAsync(host, MethodName.ChatListPart, params.toJson()));
  }

  private static async listAttachedAsync(host: CoreHost): Promise<string> {
    const listed = await ChatsServiceTests.succeedAsync(host, MethodName.AttachedFolderList, null);

    return JsonReader.fromValue({ items: listed }).readObjectArray("items").map(t => AttachedFolderState.fromJson(t.toJson()))
      .map(t => `${t.folder} ${t.folderMissing}`).join(",");
  }

  private static attachedChanges(host: CoreHost): string[] {
    return host.listener.events.filter(t => t.name === EventName.AttachedFolderChanged).map(t => AttachedFolderState.fromJson(t.payload))
      .map(t => `${t.folder} ${t.folderMissing}`);
  }
}
