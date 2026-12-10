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
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChangeEntity, Resources } from "@noldova/teamrun.core";
import { ChatFindParams, ChatMemberModeParams, ChatMemberSettings, ChatMemberSettingsParams, ChatPlanFirstParams, ConversationMemberParams, ConversationPosition, Harness, ObservedSettings, Provenance, ReadingPositionSaveParams, RunOutput,
  TeammateCreateParams, TeammateIdParams, TeammateUpdateParams, type MessageSearchHit } from "@noldova/teamrun.protocol";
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
  Conversation,
  ConversationCreateParams,
  ConversationIdParams,
  ConversationListParams,
  ConversationMoveParams,
  ConversationRenameParams,
  ConversationResponder,
  ConversationResponderParams,
  ConversationRewindParams,
  ConversationSearchHit,
  ConversationSearchParams,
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
  ProjectIdParams,
  Request,
  RequestedSettings
} from "@noldova/teamrun.protocol";

import { BusyFileError } from "../../fixtures/busy-file-error.fixture.js";
import { CodedError } from "../../fixtures/coded-error.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { HandoverSummaryRow } from "../../fixtures/handover-summary-row.fixture.js";
import { HeldCopy } from "../../fixtures/held-copy.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ConversationsServiceTests {
  private static readonly DELETED_MARK: string = "deleted-chat-494 ";
  private static readonly LARGE_TEXT: string = ConversationsServiceTests.DELETED_MARK.repeat(6_000);

  @TestMethod
  public async deletingAChatLeavesNoneOfItsTextInTheSearchIndexOrTheChangeFeedAndShrinksTheFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    await host.engine.sendAsync(new MessageSendParams(conversation.id, ConversationsServiceTests.LARGE_TEXT, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();
    const file = join(host.directory.path, Resources.databaseFileName);
    const before = statSync(file).size;
    Assert.isTrue(await ConversationsServiceTests.countIndexRowsAsync(host) > 0);

    await host.conversations.deleteAsync(new ConversationIdParams(conversation.id));
    await host.context.whenReclaimedAsync();

    const changes = await host.context.database.changeFeed.readAfterAsync(0);
    Assert.areEqual(JSON.stringify({ id: conversation.id }), changes.filter(t => t.entityId === conversation.id).map(t => t.payload).join("|"));
    Assert.isFalse(changes.some(t => t.payload.includes(ConversationsServiceTests.DELETED_MARK)));
    Assert.areEqual(0, await ConversationsServiceTests.countIndexRowsAsync(host));
    Assert.areEqual(0, statSync(`${file}-wal`).size);
    Assert.isTrue(statSync(file).size + ConversationsServiceTests.LARGE_TEXT.length < before, `${statSync(file).size} of ${before} bytes`);
    Assert.areEqual(0, host.log.lines.length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async aRewindLeavesNoneOfTheRemovedMessagesInTheSearchIndexOrTheChangeFeedOnceItsTransactionEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const provider = (await host.providerOfAsync()).id;
    await host.engine.sendAsync(new MessageSendParams(conversation.id, "Kept", new RequestedSettings("fake", null, null), provider));
    await host.engine.waitForIdle();
    const rewound = await host.engine.sendAsync(new MessageSendParams(conversation.id, ConversationsServiceTests.LARGE_TEXT, new RequestedSettings("fake", null, null), provider));
    await host.engine.waitForIdle();
    const removed = (await host.messages.listAsync(new MessageListParams(conversation.id, null))).slice(2);
    Assert.areEqual(rewound.sent.id, removed[0]?.id);
    Assert.areEqual(2, removed.length);
    const removedIds = removed.map(t => t.id);
    const file = join(host.directory.path, Resources.databaseFileName);

    await host.engine.rewindAsync(new ConversationRewindParams(conversation.id, rewound.sent.id, false));
    await host.context.whenReclaimedAsync();

    const changes = await host.context.database.changeFeed.readAfterAsync(0);
    Assert.areEqual(removedIds.map(t => JSON.stringify({ id: t })).join("|"), changes.filter(t => removedIds.includes(t.entityId)).map(t => t.payload).join("|"));
    Assert.areEqual(1, await ConversationsServiceTests.countIndexSegmentsAsync(host));
    Assert.areEqual(1, (await host.conversations.searchMessagesAsync(new ConversationSearchParams("Kept", 10))).hits.length);
    Assert.areEqual(0, (await host.conversations.searchMessagesAsync(new ConversationSearchParams(ConversationsServiceTests.DELETED_MARK.trim(), 10))).hits.length);
    Assert.areEqual(0, statSync(`${file}-wal`).size);
  }

  @TestMethod
  public async aRewindRemovesEveryHandoverSummaryThatCoversARemovedMessageAndLeavesNoneOfItsTextInTheFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const other = await host.createConversationAsync();
    const provider = (await host.providerOfAsync()).id;
    await host.engine.sendAsync(new MessageSendParams(conversation.id, "Kept", new RequestedSettings("fake", null, null), provider));
    await host.engine.waitForIdle();
    const rewound = await host.engine.sendAsync(new MessageSendParams(conversation.id, "Removed", new RequestedSettings("fake", null, null), provider));
    await host.engine.waitForIdle();
    const connection = host.context.database.connection;
    await new HandoverSummaryRow(conversation.id, "before", 1, "Kept summary").saveAsync(connection);
    await new HandoverSummaryRow(conversation.id, "at", 2, "Summary at the rewind").saveAsync(connection);
    await new HandoverSummaryRow(conversation.id, "after", 3, ConversationsServiceTests.LARGE_TEXT).saveAsync(connection);
    await new HandoverSummaryRow(other.id, "after", 3, "Other chat's summary").saveAsync(connection);
    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();
    const file = join(host.directory.path, Resources.databaseFileName);
    const heldBefore = readFileSync(file).includes(ConversationsServiceTests.DELETED_MARK);

    await host.engine.rewindAsync(new ConversationRewindParams(conversation.id, rewound.sent.id, false));
    await host.context.whenReclaimedAsync();

    const kept = (await connection.queryAsync(new SqlQuery("SELECT chatId, teammateId, text FROM handoverSummaries")))
      .map(t => `${t.readString("chatId") === conversation.id ? "rewound" : "other"}:${t.readString("teammateId")}:${t.readString("text")}`).sort();
    Assert.areEqual("other:after:Other chat's summary|rewound:before:Kept summary", kept.join("|"));
    Assert.areEqual(0, statSync(`${file}-wal`).size);
    Assert.isTrue(heldBefore);
    Assert.isFalse(readFileSync(file).includes(ConversationsServiceTests.DELETED_MARK));
  }

  @TestMethod
  public async aReclaimThatFailsLeavesTheDeleteDoneWithTheChatsFilesRemovedLogsItAndTheNextReclaimFinishesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const sent = await host.engine.sendAsync(new MessageSendParams(conversation.id, ConversationsServiceTests.LARGE_TEXT, new RequestedSettings("fake", null, null),
      (await host.providerOfAsync()).id, [new AttachmentInput("a.txt", "text/plain", Buffer.from("a").toString("base64"), null)]));
    await host.engine.waitForIdle();
    const [attachment] = sent.sent.attachments;
    Assert.isDefined(attachment);
    Assert.isTrue(existsSync(attachment.path));
    const file = join(host.directory.path, Resources.databaseFileName);
    const connection = host.context.database.connection;
    const reclaim = mock.method(connection, "reclaimSpaceAsync", async () => {
      throw new DataException("The disk is full.");
    });

    await host.conversations.deleteAsync(new ConversationIdParams(conversation.id));
    await host.context.whenReclaimedAsync();

    Assert.isNull(await host.conversations.findAsync(conversation.id));
    Assert.isFalse(existsSync(attachment.path));
    Assert.areEqual(Resources.formatSpaceNotReclaimed("DataException"), host.log.lines.join("|"));
    Assert.isTrue(statSync(`${file}-wal`).size > 0);
    reclaim.mock.restore();

    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();

    Assert.areEqual(0, statSync(`${file}-wal`).size);
    Assert.areEqual(1, host.log.lines.length);
  }

  @TestMethod
  public async refusesAFolderThatIsntAnAbsolutePathToAFolderAChatInAProjectAnUnknownChatAndAnyChangeWhileAReplyRunsInTheChatOrTheFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ConversationsServiceTests.folder(join(host.directory.path, "site"), { "a.txt": "a" });
    const other = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const inProject = await host.createConversationAsync();
    const refusal = async (method: MethodName, payload: unknown): Promise<string> =>
      (await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)))).info?.name ?? "none";

    const refused = [
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, "site").toJson()),
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, join(host.directory.path, "gone")).toJson()),
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, join(site, "a.txt")).toJson()),
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(inProject.id, site).toJson()),
      await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams("missing", site).toJson()),
      await refusal(MethodName.ChatFolderDetach, new ConversationIdParams("missing").toJson())
    ];
    await ConversationsServiceTests.attachAsync(host, chat.id, site);
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(await ConversationsServiceTests.paramsAsync(host, chat.id, "Wait"));
    await host.adapter.requested(1);
    try {
      refused.push(await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, join(host.directory.path, "chats")).toJson()),
        await refusal(MethodName.ChatFolderDetach, new ConversationIdParams(chat.id).toJson()),
        await refusal(MethodName.ChatFolderAttach, new ChatFolderAttachParams(other.id, site).toJson()));
    }
    finally {
      await host.engine.cancelAsync(new MessageIdParams(sent.replies[0]?.id ?? String.empty));
      await host.engine.waitForIdle();
    }

    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.Conflict, ErrorCode.NotFound, ErrorCode.NotFound,
      ErrorCode.Conflict, ErrorCode.Conflict, ErrorCode.Conflict].join(","), refused.join(","));
    Assert.areEqual(site, (await host.conversations.findAsync(chat.id))?.attachedFolder);
    Assert.isNull((await host.conversations.findAsync(other.id))?.attachedFolder ?? null);
    Assert.isNull((await host.conversations.findAsync(inProject.id))?.attachedFolder ?? null);
  }

  @TestMethod
  public async refusesAFolderWhoseCheckDoesntAnswerInTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const share = ConversationsServiceTests.folder(join(host.directory.path, "share"), {});
    host.folderStat.hold(share);
    const before = host.folderStat.paths.length;

    const attaching = Assert.throwsAsync(() => host.conversations.attachFolderAsync(new ChatFolderAttachParams(chat.id, share), t => host.projects.checkFolderAsync(t, null)),
      ServiceException);
    await host.until("the held folder check", () => host.folderStat.paths.length > before);
    host.timer.advance(1_000);
    const refused = await attaching;
    host.folderStat.release(share, true);

    Assert.areEqual(`${ErrorCode.InvalidParams} ${Resources.formatFolderNotAttached(share)}`, `${refused.info.name} ${refused.message}`);
    Assert.isNull((await host.conversations.findAsync(chat.id))?.attachedFolder ?? null);
  }

  @TestMethod
  public async refusesTheAttachWhenTheChatMovesIntoAProjectWhileItsFolderIsChecked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ConversationsServiceTests.folder(join(host.directory.path, "site"), {});
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;

    const attaching = Assert.throwsAsync(() => host.conversations.attachFolderAsync(new ChatFolderAttachParams(chat.id, site), t => host.projects.checkFolderAsync(t, null)),
      ServiceException);
    await host.until("the held folder check", () => host.folderStat.paths.length > before);
    await ConversationsServiceTests.succeedAsync(host, MethodName.ChatMove, new ConversationMoveParams(chat.id, project.id).toJson());
    host.folderStat.release(site, true);
    const refused = await attaching;

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatChatInProject(chat.id)}`, `${refused.info.name} ${refused.message}`);
    const found = await host.conversations.findAsync(chat.id);
    Assert.areEqual(`${project.id} null`, `${found?.projectId} ${found?.attachedFolder}`);
  }

  @TestMethod
  public async marksTheAttachedFolderMissingWhenATurnFindsItGoneAndClearsItWhenAListingOrAnAttachFindsItBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const other = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ConversationsServiceTests.folder(join(host.directory.path, "site"), { "a.txt": "a" });
    await ConversationsServiceTests.attachAsync(host, chat.id, site);
    await ConversationsServiceTests.attachAsync(host, other.id, site);
    const listedPresent = await ConversationsServiceTests.listAttachedAsync(host);
    rmSync(site, { recursive: true });

    await host.engine.sendAsync(await ConversationsServiceTests.paramsAsync(host, chat.id, "Work"));
    await host.engine.waitForIdle();
    const listedMissing = await ConversationsServiceTests.listAttachedAsync(host);
    mkdirSync(site);
    const listedBack = await ConversationsServiceTests.listAttachedAsync(host);
    rmSync(site, { recursive: true });
    await host.engine.sendAsync(await ConversationsServiceTests.paramsAsync(host, other.id, "Work"));
    await host.engine.waitForIdle();
    mkdirSync(site);
    await ConversationsServiceTests.attachAsync(host, other.id, site);
    await ConversationsServiceTests.succeedAsync(host, MethodName.ChatFolderDetach, new ConversationIdParams(chat.id).toJson());

    Assert.areEqual(`${site} false|${site} true|${site} false`, [listedPresent, listedMissing, listedBack].join("|"));
    Assert.areEqual(`${site} true,${site} false,${site} true,${site} false`, ConversationsServiceTests.attachedChanges(host).join(","));
    Assert.areEqual(`${site} false`, await ConversationsServiceTests.listAttachedAsync(host));
  }

  @TestMethod
  public async answersTheAttachedFolderListWithTheLastKnownStateOnceItsWaitPassesAndPublishesWhatTheCheckFindsLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ConversationsServiceTests.folder(join(host.directory.path, "site"), {});
    await ConversationsServiceTests.attachAsync(host, chat.id, site);
    host.folderStat.hold(site);
    const asked = host.folderStat.paths.length;

    const listing = ConversationsServiceTests.listAttachedAsync(host);
    await host.until("the held folder check", () => host.folderStat.paths.length > asked);
    host.timer.advance(500);
    const listed = await listing;
    const changed = host.listener.next(EventName.AttachedFolderChanged);
    rmSync(site, { recursive: true });
    host.folderStat.release(site, false);
    const change = AttachedFolderState.fromJson((await changed).payload);

    Assert.areEqual(`${site} false`, listed);
    Assert.areEqual(`${site} true`, `${change.folder} ${change.folderMissing}`);
    Assert.areEqual(`${site} true`, await ConversationsServiceTests.listAttachedAsync(host));
  }

  @TestMethod
  public async keepsTheMarkOfANewerCheckWhenAnOlderListingCheckEndsLaterAndFindsTheFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ConversationsServiceTests.folder(join(host.directory.path, "site"), {});
    await ConversationsServiceTests.attachAsync(host, chat.id, site);
    host.folderStat.hold(site);
    const asked = host.folderStat.paths.length;

    const listing = ConversationsServiceTests.listAttachedAsync(host);
    await host.until("the held folder check", () => host.folderStat.paths.length > asked);
    host.timer.advance(500);
    const listed = await listing;
    rmSync(site, { recursive: true });
    await host.engine.sendAsync(await ConversationsServiceTests.paramsAsync(host, chat.id, "Work"));
    await host.engine.waitForIdle();
    host.folderStat.release(site, true);
    const listedAfter = await ConversationsServiceTests.listAttachedAsync(host);

    Assert.areEqual(`${site} false|${site} true`, [listed, listedAfter].join("|"));
    Assert.areEqual(`${site} true`, ConversationsServiceTests.attachedChanges(host).join(","));
  }

  @TestMethod
  public async refusesADeleteOfTheChatWhileItMovesIntoAProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ConversationsServiceTests.folder(join(host.directory.path, "site"), { "a.txt": "a" });
    await ConversationsServiceTests.attachAsync(host, chat.id, site);
    const folders = host.context.chatFolders;
    const original = folders.copyToAsync.bind(folders);
    const deletes: string[] = [];
    const copy = mock.method(folders, "copyToAsync", async (conversationId: string, target: string, copies: string[]): Promise<void> => {
      for (const expectedFiles of [null, 0])
        deletes.push(await host.conversations.deleteAsync(new ConversationIdParams(conversationId), undefined, expectedFiles)
          .then(() => "deleted", (error: unknown) => error instanceof ServiceException ? error.info.name : String(error)));
      await original(conversationId, target, copies);
    });
    try {
      await host.conversations.moveAsync(new ConversationMoveParams(chat.id, project.id));
    }
    finally {
      copy.mock.restore();
    }

    Assert.areEqual(`${ErrorCode.Conflict},${ErrorCode.Conflict}`, deletes.join(","));
    Assert.areEqual(project.id, (await host.conversations.findAsync(chat.id))?.projectId);
    Assert.areEqual("a.txt", readdirSync(site).join(","));
  }

  @TestMethod
  public async refusesTheAttachWhenAReplyStartsInTheChatWhileItsFolderIsChecked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ConversationsServiceTests.folder(join(host.directory.path, "site"), {});
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;
    host.adapter.holdUntilAbort = true;

    const attaching = Assert.throwsAsync(() => host.conversations.attachFolderAsync(new ChatFolderAttachParams(chat.id, site), t => host.projects.checkFolderAsync(t, null)),
      ServiceException);
    await host.until("the held folder check", () => host.folderStat.paths.length > before);
    const sent = await host.engine.sendAsync(await ConversationsServiceTests.paramsAsync(host, chat.id, "Meanwhile"));
    await host.adapter.requested(1);
    host.folderStat.release(site, true);
    const refused = await attaching;
    await host.engine.cancelAsync(new MessageIdParams(sent.replies[0]?.id ?? String.empty));
    await host.engine.waitForIdle();

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatReplyInProgress(chat.id)}`, `${refused.info.name} ${refused.message}`);
    Assert.isNull((await host.conversations.findAsync(chat.id))?.attachedFolder ?? null);
    Assert.areEqual(chat.folder, host.adapter.requests[0]?.workingDirectory);
  }

  @TestMethod
  public async neverTouchesTheAttachedFolderWhenTheChatIsDeletedMovedOrItsOwnFolderSweptEvenWithItsOwnFolderGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const deleted = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const moved = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ConversationsServiceTests.folder(join(host.directory.path, "site"), { "a.txt": "a" });
    const other = ConversationsServiceTests.folder(join(host.directory.path, "other"), { "b.txt": "b" });
    await ConversationsServiceTests.attachAsync(host, deleted.id, site);
    await ConversationsServiceTests.attachAsync(host, moved.id, other);
    await host.engine.sendAsync(await ConversationsServiceTests.paramsAsync(host, deleted.id, "Work"));
    await host.engine.waitForIdle();
    rmSync(deleted.folder ?? String.empty, { recursive: true });

    await ConversationsServiceTests.succeedAsync(host, MethodName.ChatDelete, new ConversationIdParams(deleted.id).toJson());
    const inProject = Conversation.fromJson(await ConversationsServiceTests.succeedAsync(host, MethodName.ChatMove,
      new ConversationMoveParams(moved.id, project.id).toJson()));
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
    const conversation = await host.createConversationAsync();

    const given = await host.conversations.giveTitleAsync(conversation.id, "Made");
    Assert.areEqual("Made", given?.title);
    Assert.areEqual(conversation.updatedAt, given?.updatedAt);
    Assert.isFalse(given?.edited ?? true);
    Assert.isFalse(given?.titleChosen ?? true);
    Assert.areEqual("Made", (await host.conversations.findAsync(conversation.id))?.title);
    const feed = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    Assert.isNull(await host.conversations.giveTitleAsync("missing", "Made"));
    Assert.areEqual(feed, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    await host.conversations.giveTitleAsync(conversation.id, "Made");
    Assert.areEqual(feed + 1, (await host.context.database.changeFeed.readAfterAsync(0)).length);

    const renamed = await host.conversations.renameAsync(new ConversationRenameParams(conversation.id, "Chosen"));
    Assert.isTrue(renamed.titleChosen);
    Assert.isTrue(renamed.edited);
    Assert.isNull(await host.conversations.giveTitleAsync(conversation.id, "Made again"));
    Assert.areEqual("Chosen", (await host.conversations.findAsync(conversation.id))?.title);
  }

  @TestMethod
  public async managesMembershipsIdempotentlyAndStartsFreshAfterRemoval(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const conversation = await host.createConversationAsync();
    const params = new ConversationMemberParams(conversation.id, teammate.id);
    const member = await host.conversations.addMemberAsync(params);
    const feedCount = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    Assert.areEqual(member.joinedAt, (await host.conversations.addMemberAsync(params)).joinedAt);
    Assert.areEqual(feedCount, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    await host.conversations.setMemberSessionAsync(params, "session", true);
    Assert.areEqual("session", (await host.conversations.addMemberAsync(params)).nativeSessionId);
    Assert.isTrue((await host.conversations.findMemberAsync(params))?.resumedNativeSession ?? false);
    await host.conversations.removeMemberAsync(params);
    await host.conversations.removeMemberAsync(params);
    Assert.isNull(await host.conversations.findMemberAsync(params));
    Assert.isNull((await host.conversations.addMemberAsync(params)).nativeSessionId);
    await host.conversations.deleteAsync(new ConversationIdParams(conversation.id));
    Assert.isNull(await host.conversations.findMemberAsync(params));
    Assert.isDefined(await host.teammates.findAsync(teammate.id));
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(0)).some(t =>
      t.entity === ChangeEntity.ChatMember && t.entityId === JSON.stringify([conversation.id, teammate.id]) && t.operation === ChangeOperation.Delete));
    await Assert.throwsAsync(() => host.conversations.listMembersAsync(new ConversationIdParams("missing")), ServiceException);
    await Assert.throwsAsync(() => host.conversations.addMemberAsync(params), ServiceException);
    await Assert.throwsAsync(() => host.conversations.removeMemberAsync(params), ServiceException);
    await Assert.throwsAsync(() => host.conversations.setMemberSessionAsync(params, "session", false), ServiceException);
    const another = await host.createConversationAsync();
    await Assert.throwsAsync(() => host.conversations.addMemberAsync(new ConversationMemberParams(another.id, "missing")), ServiceException);
  }

  @TestMethod
  public async removesAnIdleTeammateWhileAnotherOnesReplyRunsAndRefusesOneWhoseOwnReplyRunsNamingIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const ann = await host.teammates.createAsync(new TeammateCreateParams("Ann", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null, ann.id));
    await host.conversations.addMemberAsync(new ConversationMemberParams(chat.id, bob.id));
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "Work", null, null, [], [], ann.id));
    await host.adapter.requested(1);
    const reply = sent.replies[0]?.id ?? String.empty;
    try {
      await host.conversations.removeMemberAsync(new ConversationMemberParams(chat.id, bob.id));
      const refused = await Assert.throwsAsync(() => host.conversations.removeMemberAsync(new ConversationMemberParams(chat.id, ann.id)), ServiceException);

      Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatMemberReplyInProgress(chat.id, ann.id, reply)}`, `${refused.info.name} ${refused.message}`);
      Assert.areEqual(ann.id, (await host.conversations.listMembersAsync(new ConversationIdParams(chat.id))).map(t => t.teammateId).join(","));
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
    const conversation = await host.createConversationAsync();
    const other = await host.createConversationAsync();
    const params = new ConversationMemberParams(conversation.id, teammate.id);
    await host.conversations.addMemberAsync(params);
    await host.conversations.addMemberAsync(new ConversationMemberParams(other.id, teammate.id));
    await host.conversations.setMemberSessionAsync(params, "session", true);
    const feedCount = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const set = await host.conversations.setMemberModeAsync(new ChatMemberModeParams(conversation.id, teammate.id, "plan"));
    const kept = await host.conversations.setMemberSessionAsync(params, "next", false);
    const cleared = await host.conversations.setMemberModeAsync(new ChatMemberModeParams(conversation.id, teammate.id, null));

    Assert.areEqual("plan session true", `${set.mode} ${set.nativeSessionId} ${String(set.resumedNativeSession)}`);
    Assert.areEqual("plan", kept.mode);
    Assert.isNull(cleared.mode);
    Assert.isNull((await host.conversations.findMemberAsync(new ConversationMemberParams(other.id, teammate.id)))?.mode);
    Assert.areEqual(feedCount + 3, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(feedCount)).every(t => t.entity === ChangeEntity.ChatMember && t.operation === ChangeOperation.Update));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.setMemberModeAsync(new ChatMemberModeParams(conversation.id, "missing", "plan")),
      ServiceException)).info.name);
  }

  @TestMethod
  public async setsAMembersModelAndEffortForItsChatKeepingItsSessionAndModeAndRecordsTheChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.createProviderAsync()).id, Harness.Provider, "m1", "low"));
    const conversation = await host.createConversationAsync();
    const other = await host.createConversationAsync();
    const params = new ConversationMemberParams(conversation.id, teammate.id);
    await host.conversations.addMemberAsync(params);
    await host.conversations.addMemberAsync(new ConversationMemberParams(other.id, teammate.id));
    await host.conversations.setMemberSessionAsync(params, "session", true);
    await host.conversations.setMemberModeAsync(new ChatMemberModeParams(conversation.id, teammate.id, "plan"));
    const feedCount = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const set = await host.conversations.setMemberSettingsAsync(new ChatMemberSettingsParams(conversation.id, teammate.id, new ChatMemberSettings("m2", "high")));
    const kept = await host.conversations.setMemberModeAsync(new ChatMemberModeParams(conversation.id, teammate.id, null));
    const cleared = await host.conversations.setMemberSettingsAsync(new ChatMemberSettingsParams(conversation.id, teammate.id, null));

    Assert.areEqual("m2 high plan session true",
      `${String(set.settings?.model)} ${String(set.settings?.effort)} ${String(set.mode)} ${String(set.nativeSessionId)} ${String(set.resumedNativeSession)}`);
    Assert.areEqual("high", kept.settings?.effort);
    Assert.isNull(cleared.settings);
    Assert.isNull((await host.conversations.findMemberAsync(new ConversationMemberParams(other.id, teammate.id)))?.settings);
    Assert.areEqual("m1 low", `${String((await host.teammates.findAsync(teammate.id))?.model)} ${String((await host.teammates.findAsync(teammate.id))?.effort)}`);
    Assert.areEqual(feedCount + 3, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(feedCount)).every(t => t.entity === ChangeEntity.ChatMember && t.operation === ChangeOperation.Update));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.setMemberSettingsAsync(new ChatMemberSettingsParams(conversation.id, "missing", null)),
      ServiceException)).info.name);
  }

  @TestMethod
  public async turnsAChatsPlanFirstOnAndOffKeepingItsUpdateTimeAndRecordsOnlyAChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const feedCount = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const on = await host.conversations.setPlanFirstAsync(new ChatPlanFirstParams(conversation.id, true));
    const again = await host.conversations.setPlanFirstAsync(new ChatPlanFirstParams(conversation.id, true));
    const stored = (await host.conversations.findAsync(conversation.id))!;
    const off = await host.conversations.setPlanFirstAsync(new ChatPlanFirstParams(conversation.id, false));

    Assert.areEqual(JSON.stringify([true, true, true, false]), JSON.stringify([on.planFirst, again.planFirst, stored.planFirst, off.planFirst]));
    Assert.areEqual(conversation.updatedAt, stored.updatedAt);
    Assert.isFalse((await host.conversations.findAsync(conversation.id))!.planFirst);
    Assert.areEqual(feedCount + 2, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(feedCount)).every(t => t.entity === ChangeEntity.Chat && t.operation === ChangeOperation.Update));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.setPlanFirstAsync(new ChatPlanFirstParams("missing", true)), ServiceException)).info.name);
  }

  @TestMethod
  public async approvesAndReopensEachMembersPlanOnItsOwnAndPlansFirstForEveryMemberAgainOnceTurnedOnRecordingOnlyAChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const members = async (): Promise<string> => {
      const found = (await host.conversations.findAsync(conversation.id))!;
      return ["t-bob", "t-carol", null].map(t => found.plansFirst(t)).join(",");
    };
    const feedCount = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const notPlanning = await host.conversations.approvePlanAsync(conversation.id, "t-bob");
    await host.conversations.setPlanFirstAsync(new ChatPlanFirstParams(conversation.id, true));
    await host.conversations.approvePlanAsync(conversation.id, "t-bob");
    const bob = await members();
    await host.conversations.approvePlanAsync(conversation.id, "t-bob");
    await host.conversations.approvePlanAsync(conversation.id, null);
    const both = await members();
    await host.conversations.reopenPlanAsync(conversation.id, "t-bob");
    const reopened = await members();
    await host.conversations.reopenPlanAsync(conversation.id, "t-bob");
    await host.conversations.approvePlanAsync(conversation.id, "t-bob");
    const stored = (await host.conversations.findAsync(conversation.id))!;
    await host.conversations.setPlanFirstAsync(new ChatPlanFirstParams(conversation.id, true));
    const again = await members();

    Assert.areEqual(JSON.stringify(conversation.toJson()), JSON.stringify(notPlanning.toJson()));
    Assert.areEqual("false,true,true", bob);
    Assert.areEqual("false,true,false", both);
    Assert.areEqual("true,true,false", reopened);
    Assert.areEqual("true,true,true", again);
    Assert.areEqual(conversation.updatedAt, stored.updatedAt);
    Assert.areEqual(feedCount + 6, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.approvePlanAsync("missing", null), ServiceException)).info.name);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.reopenPlanAsync("missing", null), ServiceException)).info.name);
  }

  @TestMethod
  public async rollsBackProviderChangesAndDeletionWhenAnyMembershipIsBusy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const replacement = await host.createProviderAsync("fake", "Replacement");
    const first = await host.createConversationAsync();
    const second = await host.createConversationAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const firstMember = new ConversationMemberParams(first.id, teammate.id);
    const secondMember = new ConversationMemberParams(second.id, teammate.id);
    await host.conversations.addMemberAsync(firstMember);
    await host.conversations.addMemberAsync(secondMember);
    await host.conversations.setMemberSessionAsync(firstMember, "first-session", false);
    await host.conversations.setMemberSessionAsync(secondMember, "second-session", false);
    const provenance = new Provenance(provider.id, new RequestedSettings("fake", null, null),
      new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message("busy", second.id, 0, MessageAuthor.Provider, null, MessageStatus.Pending, [], provenance, "t", null, null);
    await host.messages.insertAsync(reply);
    const before = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    await Assert.throwsAsync(() => host.teammates.updateAsync(new TeammateUpdateParams(teammate.id, "Alice", null, replacement.id,
      Harness.Provider, null, null)), ServiceException);
    Assert.areEqual(provider.id, (await host.teammates.findAsync(teammate.id))?.providerId);
    Assert.areEqual("first-session", (await host.conversations.findMemberAsync(firstMember))?.nativeSessionId);
    await Assert.throwsAsync(() => host.teammates.deleteAsync(new TeammateIdParams(teammate.id)), ServiceException);
    Assert.isFalse(await host.conversations.findMemberAsync(firstMember) === null);
    Assert.areEqual(before, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    await host.teammates.updateAsync(new TeammateUpdateParams(teammate.id, "Alice", "New role", provider.id, Harness.Provider, "new-model", "low"));
    Assert.areEqual("second-session", (await host.conversations.findMemberAsync(secondMember))?.nativeSessionId);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Cancelled, "end"));
    await host.teammates.deleteAsync(new TeammateIdParams(teammate.id));
    Assert.isNull(await host.conversations.findMemberAsync(firstMember));
    Assert.isNull(await host.conversations.findMemberAsync(secondMember));
  }

  @TestMethod
  public async resetsAndRemovesATeammatesMembershipsInATransactionOfItsOwnWhenGivenNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const params = new ConversationMemberParams((await host.createConversationAsync()).id, teammate.id);
    await host.conversations.addMemberAsync(params);
    await host.conversations.setMemberSessionAsync(params, "first-session", true, provider.id);

    await host.conversations.resetTeammateSessionsAsync(teammate.id);
    const afterTeammateReset = await host.conversations.findMemberAsync(params);
    await host.conversations.setMemberSessionAsync(params, "second-session", false, provider.id);
    await host.conversations.resetProviderSessionsAsync(provider.id);
    const afterProviderReset = await host.conversations.findMemberAsync(params);
    await host.conversations.removeTeammateMembersAsync(teammate.id);

    Assert.areEqual(JSON.stringify([null, false]), JSON.stringify([afterTeammateReset?.nativeSessionId, afterTeammateReset?.resumedNativeSession]));
    Assert.isNotNull(afterProviderReset);
    Assert.isNull(afterProviderReset.nativeSessionId);
    Assert.isNull(await host.conversations.findMemberAsync(params));
  }

  @TestMethod
  public async preservesInsertionOrderWhenCreationTimesTie(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const timestamp = "2026-09-14T00:00:00.000Z";
    const first = new Conversation("00000000-0000-7000-8000-000000000002", project.id, "first", timestamp, timestamp);
    const second = new Conversation("00000000-0000-7000-8000-000000000001", project.id, "second", timestamp, timestamp);
    for (const conversation of [first, second])
      await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
        [conversation.id, project.id, JSON.stringify(conversation.toJson()), timestamp, timestamp]));

    Assert.areEqual([first.id, second.id].join(","), (await host.conversations.listAsync(new ConversationListParams(project.id))).map(t => t.id).join(","));
  }

  @TestMethod
  public async refusesToDeleteAnUnreconciledOpenReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    await host.messages.insertAsync(new Message("orphan", conversation.id, 0, MessageAuthor.User, null, MessageStatus.Running, [], null, "t", null, null));
    const failure = await Assert.throwsAsync(() => host.conversations.deleteAsync(new ConversationIdParams(conversation.id)), ServiceException);
    Assert.areEqual(ErrorCode.Conflict, failure.info.name);
    Assert.isNotNull(await host.conversations.findAsync(conversation.id));
  }

  @TestMethod
  public async createsListsAndFindsConversations(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();

    const untitled = await host.conversations.createAsync(new ConversationCreateParams(project.id, null));
    const titled = await host.conversations.createAsync(new ConversationCreateParams(project.id, "Login"));
    const listed = await host.conversations.listAsync(new ConversationListParams(project.id));

    Assert.areEqual("New chat", untitled.title);
    Assert.areEqual("Login", titled.title);
    Assert.areEqual(project.id, titled.projectId);
    Assert.areEqual([untitled.id, titled.id].join(","), listed.map(t => t.id).join(","));
    Assert.areEqual("Login", (await host.conversations.findAsync(titled.id))?.title);
    Assert.isNull(await host.conversations.findAsync("nope"));
    Assert.areEqual(2, (await host.context.database.changeFeed.readAfterAsync(0)).filter(t => t.entity === ChangeEntity.Chat).length);
  }

  @TestMethod
  public async listsTheProjectsChatsWithNoMessageAndNoDraftContent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chats: Conversation[] = [];
    for (let i = 0; i < 6; i++)
      chats.push(await host.createConversationAsync(project));
    const [blank, spaced, worded, attached, discarded, sent] = chats;
    await host.createConversationAsync(await host.openProjectAsync("beta"));
    await host.drafts.saveAsync(new DraftSaveParams(spaced!.id, " \n\t", []));
    await host.drafts.saveAsync(new DraftSaveParams(worded!.id, "Look", []));
    await host.drafts.saveAsync(new DraftSaveParams(attached!.id, "", [new AttachmentInput("a.txt", "text/plain", Buffer.from("a").toString("base64"), null)]));
    const draft = await host.drafts.saveAsync(new DraftSaveParams(discarded!.id, "Gone", []));
    await host.drafts.discardAsync(new DraftDiscardParams(discarded!.id, draft.revision));
    await host.messages.insertAsync(new Message("m", sent!.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));

    const empty = await host.conversations.listEmptyAsync(new ConversationListParams(project.id));

    Assert.areEqual([blank!.id, spaced!.id, discarded!.id].join(","), empty.map(t => t.id).join(","));
  }

  @TestMethod
  public async leavesOutOfTheEmptyChatsOneThePersonRenamedMovedChoseSettingsForOrChangedTheTeammatesOf(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const other = await host.openProjectAsync("beta");
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const chats: Conversation[] = [];
    for (let i = 0; i < 6; i++)
      chats.push(await host.createConversationAsync(project));
    const [untouched, kept, renamed, chosen, joined, left] = chats;
    const moved = await host.createConversationAsync(other);
    const started = await host.conversations.createAsync(new ConversationCreateParams(project.id, null, bob.id));
    await host.conversations.setResponderAsync(new ConversationResponderParams(kept!.id, new ConversationResponder(bob.id)));
    await host.conversations.renameAsync(new ConversationRenameParams(renamed!.id, "Login"));
    await host.conversations.setResponderAsync(new ConversationResponderParams(chosen!.id, new ConversationResponder(bob.id), true));
    await host.conversations.addMemberAsync(new ConversationMemberParams(joined!.id, bob.id));
    await host.conversations.addMemberAsync(new ConversationMemberParams(left!.id, bob.id));
    await host.conversations.removeMemberAsync(new ConversationMemberParams(left!.id, bob.id));
    await host.conversations.moveAsync(new ConversationMoveParams(moved.id, project.id));

    const empty = await host.conversations.listEmptyAsync(new ConversationListParams(project.id));

    Assert.areEqual([untouched!.id, kept!.id, started.id].join(","), empty.map(t => t.id).join(","));
    Assert.areEqual(bob.id, (await host.conversations.listMembersAsync(new ConversationIdParams(started.id))).map(t => t.teammateId).join(","));
    for (const conversation of [renamed!, chosen!, joined!, left!, moved])
      Assert.isTrue((await host.conversations.findAsync(conversation.id))?.edited ?? false);
    Assert.isFalse(started.edited || ((await host.conversations.findAsync(kept!.id))?.edited ?? true));
  }

  @TestMethod
  public async marksAChatEditedOnceAndNotForATeammateItAlreadyHasOrALeaveThatChangesNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const ann = await host.teammates.createAsync(new TeammateCreateParams("Ann", null, provider.id, Harness.Provider, null, null));
    const started = await host.conversations.createAsync(new ConversationCreateParams((await host.openProjectAsync()).id, null, bob.id));
    const updates = async (): Promise<number> => (await host.context.database.changeFeed.readAfterAsync(0))
      .filter(t => t.entity === ChangeEntity.Chat && t.entityId === started.id && t.operation === ChangeOperation.Update).length;

    await host.conversations.addMemberAsync(new ConversationMemberParams(started.id, bob.id));
    await host.conversations.removeMemberAsync(new ConversationMemberParams(started.id, ann.id));

    Assert.isFalse((await host.conversations.findAsync(started.id))?.edited ?? true);
    Assert.areEqual(0, await updates());
    await host.conversations.addMemberAsync(new ConversationMemberParams(started.id, ann.id));
    await host.conversations.removeMemberAsync(new ConversationMemberParams(started.id, ann.id));
    Assert.isTrue((await host.conversations.findAsync(started.id))?.edited ?? false);
    Assert.areEqual(1, await updates());
  }

  @TestMethod
  public async startsNoChatAndLogsNothingWhenTheTeammateItStartsWithIsMissing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const logged = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const failure = await Assert.throwsAsync(() => host.conversations.createAsync(new ConversationCreateParams(project.id, null, "gone")), ServiceException);

    Assert.areEqual(ErrorCode.NotFound, failure.info.name);
    Assert.areEqual(0, (await host.conversations.listAsync(new ConversationListParams(project.id))).length);
    Assert.areEqual(logged, (await host.context.database.changeFeed.readAfterAsync(0)).length);
  }

  @TestMethod
  public async rejectsAnUnknownProject(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const failure = await Assert.throwsAsync(() => host.conversations.createAsync(new ConversationCreateParams("nope", null)), ServiceException);

    Assert.areEqual(ErrorCode.NotFound, failure.info.name);
  }

  @TestMethod
  public async movesAConversationToAnotherProjectAndLogsTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const other = await host.openProjectAsync("beta");

    const moved = await host.conversations.moveAsync(new ConversationMoveParams(conversation.id, other.id));

    Assert.areEqual(other.id, moved.projectId);
    Assert.areEqual(other.id, (await host.conversations.findAsync(conversation.id))?.projectId);
    Assert.areEqual(1, (await host.conversations.listAsync(new ConversationListParams(other.id))).length);
    Assert.areEqual(0, (await host.conversations.listAsync(new ConversationListParams(conversation.projectId))).length);
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
    const missingConversation = await Assert.throwsAsync(() => host.conversations.moveAsync(new ConversationMoveParams("nope", other.id)), ServiceException);
    Assert.areEqual(ErrorCode.NotFound, missingConversation.info.name);
    const missingProject = await Assert.throwsAsync(() => host.conversations.moveAsync(new ConversationMoveParams(conversation.id, "nope")), ServiceException);
    Assert.areEqual(ErrorCode.NotFound, missingProject.info.name);
  }

  @TestMethod
  public async refusesAMoveOrDeleteOfAChatWithoutAProjectWhoseFolderGainedAFileAfterItsCountAndActsOnTheCountItHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("beta");
    const moving = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const deleting = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    for (const chat of [moving, deleting]) {
      const folder = host.context.chatFolders.prepare(chat.id);
      writeFileSync(join(folder, "counted.txt"), "counted");
      writeFileSync(join(folder, "late.txt"), "written after the count");
    }

    const moveRefused = await Assert.throwsAsync(() => host.conversations.moveAsync(new ConversationMoveParams(moving.id, project.id, 1)), ServiceException);
    const deleteRefused = await Assert.throwsAsync(() => host.conversations.deleteAsync(new ConversationIdParams(deleting.id), undefined, 1), ServiceException);

    for (const failure of [moveRefused, deleteRefused]) {
      Assert.areEqual(ErrorCode.Conflict, failure.info.name);
      Assert.areEqual(Resources.formatChatFilesChanged(1, 2), failure.message);
    }
    Assert.isFalse(existsSync(join(project.rootPath, "counted.txt")));
    Assert.isNull((await host.conversations.findAsync(moving.id))?.projectId);
    Assert.isNotNull(await host.conversations.findAsync(deleting.id));
    await host.conversations.moveAsync(new ConversationMoveParams(moving.id, project.id, 2));
    await host.conversations.deleteAsync(new ConversationIdParams(deleting.id), undefined, 2);
    const ofProject = await host.createConversationAsync(project);
    await host.conversations.deleteAsync(new ConversationIdParams(ofProject.id), undefined, 5);
    Assert.isTrue(existsSync(join(project.rootPath, "late.txt")));
    Assert.isNull(await host.conversations.findAsync(deleting.id));
    Assert.isNull(await host.conversations.findAsync(ofProject.id));
  }

  @TestMethod
  public async holdsTheFolderOfAChatWithoutAProjectFromItsCountThroughItsDeleteSoNoTurnStartsInBetween(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const folders = host.context.chatFolders;
    writeFileSync(join(folders.prepare(chat.id), "counted.txt"), "counted");
    const turns: (string | null)[] = [];
    const original = folders.countFilesAsync.bind(folders);
    const count = mock.method(folders, "countFilesAsync", (conversationId: string): Promise<number> => {
      turns.push(host.context.projectActivity.tryEnterTurn(folders.pathOf(conversationId)));
      return original(conversationId);
    });
    try {
      await host.conversations.deleteAsync(new ConversationIdParams(chat.id), undefined, 1);
    }
    finally {
      count.mock.restore();
    }

    Assert.areEqual("null", turns.map(t => String(t)).join(","));
    Assert.isNull(await host.conversations.findAsync(chat.id));
    host.context.projectActivity.requireIdle(folders.pathOf(chat.id));
  }

  @TestMethod
  public async renamesAConversationAndLogsTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();

    const renamed = await host.conversations.renameAsync(new ConversationRenameParams(conversation.id, "Renamed"));

    Assert.areEqual("Renamed", renamed.title);
    Assert.areEqual("Renamed", (await host.conversations.findAsync(conversation.id))?.title);
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.renameAsync(new ConversationRenameParams("nope", "x")), ServiceException)).info.name);
  }

  @TestMethod
  public async touchesAConversationSoItListsFirstAmongTheNewestAndLogsTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const timestamp = "2026-09-14T00:00:00.000Z";
    const old = new Conversation("00000000-0000-7000-8000-000000000001", project.id, "Login", timestamp, timestamp);
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
      [old.id, project.id, JSON.stringify(old.toJson()), timestamp, timestamp]));

    const touched = await host.conversations.touchAsync(new ConversationIdParams(old.id));

    Assert.areEqual("Login", touched.title);
    Assert.areEqual(timestamp, touched.createdAt);
    Assert.isTrue(touched.updatedAt > timestamp);
    Assert.areEqual(touched.updatedAt, (await host.conversations.findAsync(old.id))?.updatedAt);
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.touchAsync(new ConversationIdParams("nope")), ServiceException)).info.name);
  }

  @TestMethod
  public async setsAndClearsTheChosenTeammateOrDefaultTeammateKeepingTheUpdateTimeAndLogsTheUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const timestamp = "2026-09-14T00:00:00.000Z";
    const old = new Conversation("00000000-0000-7000-8000-000000000001", project.id, "Login", timestamp, timestamp);
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
      [old.id, project.id, JSON.stringify(old.toJson()), timestamp, timestamp]));
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Reviews", provider.id, Harness.Provider, null, null));
    const fallback = (providerId: string | null, kind: string = "fake"): ConversationResponder =>
      new ConversationResponder(null, new RequestedSettings(kind, "m1", null), providerId);
    const updatedAt = async (): Promise<string | undefined> =>
      (await host.context.database.connection.queryAsync(new SqlQuery("SELECT updatedAt FROM chats WHERE id = ?", [old.id])))[0]?.readString("updatedAt");

    const chosen = await host.conversations.setResponderAsync(new ConversationResponderParams(old.id, new ConversationResponder(bob.id)));

    Assert.areEqual([bob.id, timestamp, bob.id, timestamp].join(","),
      [chosen.responder?.teammateId, chosen.updatedAt, (await host.conversations.findAsync(old.id))?.responder?.teammateId, await updatedAt()].join(","));
    Assert.areEqual(ChangeOperation.Update, (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.operation);
    await host.conversations.setResponderAsync(new ConversationResponderParams(old.id, fallback(provider.id)));
    const stored = (await host.conversations.findAsync(old.id))?.responder;
    Assert.areEqual(`null fake m1 ${provider.id}`, `${stored?.teammateId} ${stored?.requested?.kind} ${stored?.requested?.model} ${stored?.providerId}`);
    Assert.isNull((await host.conversations.setResponderAsync(new ConversationResponderParams(old.id, null))).responder);
    Assert.isNull((await host.conversations.findAsync(old.id))?.responder);
    const refusals = await Promise.all([new ConversationResponderParams("nope", new ConversationResponder(bob.id)), new ConversationResponderParams(old.id, new ConversationResponder("gone")),
      new ConversationResponderParams(old.id, fallback("gone")), new ConversationResponderParams(old.id, fallback(provider.id, "codex"))]
      .map(async t => (await Assert.throwsAsync(() => host.conversations.setResponderAsync(t), ServiceException)).info.name));
    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.InvalidParams].join(","), refusals.join(","));
    Assert.isNull((await host.conversations.findAsync(old.id))?.responder);
  }

  @TestMethod
  public async startsAResponderOnlyInAChatThatHoldsNoneAndReturnsTheResponderItHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Reviews", provider.id, Harness.Provider, null, null));
    const chat = await host.conversations.createAsync(new ConversationCreateParams(project.id, null));
    const fallback = new ConversationResponder(null, new RequestedSettings("fake", "m1", null), provider.id);

    const started = await host.conversations.setResponderAsync(new ConversationResponderParams(chat.id, new ConversationResponder(bob.id), false, true));
    const feed = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    const kept = await host.conversations.setResponderAsync(new ConversationResponderParams(chat.id, fallback, false, true));

    Assert.areEqual([bob.id, bob.id, bob.id].join(","),
      [started.responder?.teammateId, kept.responder?.teammateId, (await host.conversations.findAsync(chat.id))?.responder?.teammateId].join(","));
    Assert.areEqual(feed, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    Assert.isFalse(kept.edited);
  }

  @TestMethod
  public async keepsAChatsTeammateAgainstAResponderThePersonDidNotChooseWithoutOneWhileTheTeammateIsInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Reviews", provider.id, Harness.Provider, null, null));
    const joined = await host.conversations.createAsync(new ConversationCreateParams(project.id, null));
    const outside = await host.conversations.createAsync(new ConversationCreateParams(project.id, null));
    const picked = await host.conversations.createAsync(new ConversationCreateParams(project.id, null));
    await host.conversations.addMemberAsync(new ConversationMemberParams(joined.id, bob.id));
    await host.conversations.addMemberAsync(new ConversationMemberParams(picked.id, bob.id));
    for (const chat of [joined, outside, picked])
      await host.conversations.setResponderAsync(new ConversationResponderParams(chat.id, new ConversationResponder(bob.id)));
    const fallback = new ConversationResponder(null, new RequestedSettings("fake", "m1", null), provider.id);
    const feed = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const kept = await host.conversations.setResponderAsync(new ConversationResponderParams(joined.id, fallback));
    const cleared = await host.conversations.setResponderAsync(new ConversationResponderParams(joined.id, null));
    const unchanged = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    const replaced = await host.conversations.setResponderAsync(new ConversationResponderParams(outside.id, fallback));
    const chosen = await host.conversations.setResponderAsync(new ConversationResponderParams(picked.id, fallback, true));

    Assert.areEqual([bob.id, bob.id, bob.id, "null", "null"].join(","), [kept.responder?.teammateId, cleared.responder?.teammateId,
      (await host.conversations.findAsync(joined.id))?.responder?.teammateId, String(replaced.responder?.teammateId), String(chosen.responder?.teammateId)].join(","));
    Assert.areEqual(feed, unchanged);
    Assert.areEqual("fake", (await host.conversations.findAsync(outside.id))?.responder?.requested?.kind);
  }

  @TestMethod
  public async dropsAReadingPositionAtOrAfterTheRewoundSequenceAndKeepsAnEarlierOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [rewound, kept] = [await host.createConversationAsync(), await host.createConversationAsync()];
    await host.readingPositions.saveAsync(new ReadingPositionSaveParams([new ConversationPosition(rewound.id, "m2", 2, 0), new ConversationPosition(kept.id, "m1", 1, 0)]));

    await host.conversations.removeFromAsync(rewound.id, 2);
    await host.conversations.removeFromAsync(kept.id, 2);

    Assert.areEqual(kept.id, (await host.readingPositions.listAsync()).map(t => t.conversationId).join());
  }

  @TestMethod
  public async removesMessagesFromASequenceAndMarksTheSessionReset(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    await host.engine.sendAsync(new MessageSendParams(conversation.id, "First", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(new MessageSendParams(conversation.id, "Second", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(conversation.id, null));
    const options = [new ApprovalOption("ok", "Ok", ApprovalOutcome.Approved, ApprovalScope.Once)];
    await host.approvals.insertAsync(new Approval("apr-2", messages[3]?.id ?? "", ApprovalKind.Tool, "Bash", "Run", null, options, ApprovalStatus.Pending, null, "t", null));
    const before = (await host.context.database.changeFeed.readAfterAsync(0)).at(-1)?.sequence ?? 0;

    const removed = await host.conversations.removeFromAsync(conversation.id, 2);
    const marked = await host.conversations.setSessionResetAsync(conversation.id, true);

    Assert.areEqual("2,3", removed.map(t => t.sequence).join(","));
    Assert.areEqual("First,Working", (await host.messages.listAsync(new MessageListParams(conversation.id, null))).map(t => t.details[0]?.text).join(","));
    Assert.isNull(await host.approvals.findAsync("apr-2"));
    Assert.isTrue(marked.sessionReset);
    Assert.isTrue((await host.conversations.findAsync(conversation.id))?.sessionReset ?? false);
    const changes = await host.context.database.changeFeed.readAfterAsync(before);
    Assert.areEqual(1, changes.filter(t => t.entity === ChangeEntity.Approval && t.operation === ChangeOperation.Delete).length);
    Assert.areEqual(2, changes.filter(t => t.entity === ChangeEntity.Message && t.operation === ChangeOperation.Delete).length);
    Assert.areEqual(ChangeOperation.Update, changes.at(-1)?.operation);
    Assert.isFalse((await host.conversations.setSessionResetAsync(conversation.id, false)).sessionReset);
    const forked = await host.conversations.setForkedSessionAsync(conversation.id, new ForkedSession("fake", null, "thread-2"));
    Assert.areEqual("thread-2", forked.forkedSession?.nativeSessionId);
    Assert.areEqual("thread-2", (await host.conversations.findAsync(conversation.id))?.forkedSession?.nativeSessionId);
    Assert.isNull((await host.conversations.setSessionResetAsync(conversation.id, true)).forkedSession);
    Assert.isNull((await host.conversations.setForkedSessionAsync(conversation.id, null)).forkedSession);
    Assert.isFalse((await host.conversations.findAsync(conversation.id))?.sessionReset ?? true);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.removeFromAsync("nope", 0), ServiceException)).info.name);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.setSessionResetAsync("nope", true), ServiceException)).info.name);
  }

  @TestMethod
  public async keepsARunsOutputPerBlockUntilARewindRemovesItsMessageOrItsChatIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [conversation, kept] = [await host.createConversationAsync(), await host.createConversationAsync()];
    for (const [chat, text] of [[conversation, "First"], [conversation, "Second"], [kept, "Other"]] as const) {
      await host.engine.sendAsync(new MessageSendParams(chat.id, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
    }
    const [, first, , second] = (await host.messages.listAsync(new MessageListParams(conversation.id, null))).map(t => t.id);
    const other = (await host.messages.listAsync(new MessageListParams(kept.id, null)))[1]?.id ?? "";
    const output = (text: string): JsonObject => ({ lines: [{ text }], cutLines: 0 });
    const outputs = async (chatId: string): Promise<string> => (await host.conversations.listRunOutputsAsync(new ConversationIdParams(chatId)))
      .map(t => `${t.messageId === first ? "first" : t.messageId === second ? "second" : t.messageId}:${t.site}:${t.block}:${JSON.stringify(t.output)}`).sort().join(" ");

    await host.conversations.saveRunOutputAsync(new RunOutput(conversation.id, first ?? "", "body", 0, output("$ ls")));
    await host.conversations.saveRunOutputAsync(new RunOutput(conversation.id, first ?? "", "body", 0, output("$ pwd")));
    await host.conversations.saveRunOutputAsync(new RunOutput(conversation.id, second ?? "", "body", 1, output("$ cd")));
    await host.conversations.saveRunOutputAsync(new RunOutput(kept.id, other, "body", 0, output("$ echo")));
    const saved = await outputs(conversation.id);
    const refusals = await Promise.all([new RunOutput(kept.id, first ?? "", "body", 0, {}), new RunOutput("gone", first ?? "", "body", 0, {})]
      .map(async t => (await Assert.throwsAsync(() => host.conversations.saveRunOutputAsync(t), ServiceException)).info.name));
    await host.conversations.removeFromAsync(conversation.id, 2);
    const rewound = await outputs(conversation.id);
    await host.conversations.deleteAsync(new ConversationIdParams(conversation.id));

    Assert.areEqual('first:body:0:{"lines":[{"text":"$ pwd"}],"cutLines":0} second:body:1:{"lines":[{"text":"$ cd"}],"cutLines":0}', saved);
    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound].join(), refusals.join());
    Assert.areEqual('first:body:0:{"lines":[{"text":"$ pwd"}],"cutLines":0}', rewound);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => outputs(conversation.id), ServiceException)).info.name);
    Assert.areEqual(`${other}:body:0:{"lines":[{"text":"$ echo"}],"cutLines":0}`, await outputs(kept.id));
    Assert.areEqual(0, (await host.context.database.connection.queryAsync(new SqlQuery("SELECT 1 AS found FROM runOutputs WHERE chatId = ?", [conversation.id]))).length);
  }

  @TestMethod
  public async keepsAChatsNewestRunOutputsWithinItsCharactersDroppingTheOldestSavedAndAnyOutputLargerThanThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    for (const text of ["First", "Second", "Third"]) {
      await host.engine.sendAsync(new MessageSendParams(conversation.id, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
    }
    const [, first, , second, , third] = (await host.messages.listAsync(new MessageListParams(conversation.id, null))).map(t => t.id);
    const names = new Map([[first, "first"], [second, "second"], [third, "third"]]);
    const save = (messageId: string | undefined, characters: number): Promise<void> =>
      host.conversations.saveRunOutputAsync(new RunOutput(conversation.id, messageId ?? "", "body", 0, { lines: [{ text: "x".repeat(characters) }], cutLines: 0 }));
    const kept = async (): Promise<string> => (await host.conversations.listRunOutputsAsync(new ConversationIdParams(conversation.id))).map(t => names.get(t.messageId)).sort().join();
    const large = Resources.runOutputsKeptCharacters * 0.4;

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
  public async deletesAConversationWithItsMessagesApprovalsAndReadingPosition(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const kept = await host.createConversationAsync();
    await host.engine.sendAsync(new MessageSendParams(conversation.id, "Hello", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const reply = (await host.messages.listAsync(new MessageListParams(conversation.id, null)))[1];
    await host.approvals.insertAsync(new Approval("apr-1", reply?.id ?? "", ApprovalKind.Tool, "Bash", "Run", null, [new ApprovalOption("ok", "Ok", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null));
    await host.readingPositions.saveAsync(new ReadingPositionSaveParams([new ConversationPosition(conversation.id, reply?.id ?? "", 1, 0), new ConversationPosition(kept.id, "m1", 0, 0)]));
    await host.conversations.deleteAsync(new ConversationIdParams(conversation.id));

    const changes = await host.context.database.changeFeed.readAfterAsync(0);
    const deleted = changes.filter(t => t.operation === ChangeOperation.Delete && t.entity !== ChangeEntity.ChatMember);
    Assert.isNull(await host.conversations.findAsync(conversation.id));
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(conversation.id, null))).length);
    Assert.areEqual([kept.id].join(), (await host.readingPositions.listAsync()).map(t => t.conversationId).join());
    Assert.areEqual([ChangeEntity.Approval, ChangeEntity.Message, ChangeEntity.Message, ChangeEntity.Chat].join(), deleted.map(t => t.entity).join());
    Assert.areEqual(deleted.map(t => JSON.stringify({ id: t.entityId })).join("|"), deleted.map(t => t.payload).join("|"));
    Assert.areEqual(deleted.length, changes.filter(t => deleted.some(d => d.entityId === t.entityId)).length);
    Assert.areEqual(ChangeEntity.Chat, changes.at(-1)?.entity);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.conversations.deleteAsync(new ConversationIdParams(conversation.id)), ServiceException)).info.name);
  }

  @TestMethod
  public async searchesTitlesAndMessageTexts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const login = await host.createConversationAsync(project, "Login flow");
    const tests = await host.createConversationAsync(project, "Tests");
    const notes = await host.createConversationAsync(project, "Notes 100%");
    const text = (id: string, conversationId: string, sequence: number, content: string, at: string): Message => {
      const detail = new MessageDetail(0, DetailKind.Text, content, null, at);
      return new Message(id, conversationId, sequence, MessageAuthor.User, null, MessageStatus.Completed, [detail], null, at, null, at);
    };
    const first = "Please fix the LOGIN page as we discussed earlier today.\nIt shows a blank form after the redirect and the tests fail.";
    await host.messages.insertAsync(text("m1", tests.id, 0, first, "t1"));
    await host.messages.insertAsync(text("m2", tests.id, 1, "The login test still fails; the second message about login is the latest.", "t2"));
    await host.messages.insertAsync(text("m3", notes.id, 0, "Coverage stays at 100% after the change.", "t3"));
    await host.messages.insertAsync(text("m4", login.id, 0, "x".repeat(200) + " login " + "y".repeat(200), "t4"));
    await host.messages.insertAsync(text("m5", notes.id, 1, "z".repeat(200) + " needle " + "w".repeat(200), "t5"));
    const search = async (query: string, limit: number = 10): Promise<readonly ConversationSearchHit[]> =>
      (await host.conversations.searchAsync(new ConversationSearchParams(query, limit))).hits;

    const byLogin = await search("login");
    Assert.areEqual(2, byLogin.length);
    Assert.areEqual(1, byLogin.filter(t => t.conversationId === login.id).length);
    Assert.isNull(byLogin.find(t => t.conversationId === login.id)?.messageId);
    Assert.areEqual("Login flow", byLogin.find(t => t.conversationId === login.id)?.snippet);
    const inTests = byLogin.find(t => t.conversationId === tests.id);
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

    Assert.areEqual(1, (await search("100%")).length);
    Assert.areEqual(notes.id, (await search("100%"))[0]?.conversationId);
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
    const freezes = await host.createConversationAsync(project, "Terminal tab freezes on Windows");
    const perTeammate = await host.createConversationAsync(project, "Open a terminal per teammate");
    const login = await host.createConversationAsync(project, "Review the login flow");
    await host.conversations.addMemberAsync(new ConversationMemberParams(freezes.id, builder.id));
    await host.conversations.addMemberAsync(new ConversationMemberParams(freezes.id, reviewer.id));
    await host.conversations.addMemberAsync(new ConversationMemberParams(perTeammate.id, builder.id));
    const find = async (query: string, limit: number): Promise<string> => {
      const result = await host.conversations.findChatsAsync(new ChatFindParams(query, limit));
      return `${result.total}:${result.hits.map(t => `${t.title}[${t.teammateNames.join(",")}]${t.projectId === project.id ? "" : "!"}`).join("|")}`;
    };

    const latest = await find(" ", 2);
    const matched = await find("TERM", 10);
    const none = await find("nothing here", 10);
    await host.conversations.deleteAsync(new ConversationIdParams(freezes.id));

    Assert.areEqual("3:Review the login flow[]|Open a terminal per teammate[Builder]", latest);
    Assert.areEqual("2:Open a terminal per teammate[Builder]|Terminal tab freezes on Windows[Builder,Reviewer]", matched);
    Assert.areEqual("0:", none);
    Assert.areEqual("1:Open a terminal per teammate[Builder]", await find("term", 10));
    Assert.areEqual(login.id, (await host.conversations.findChatsAsync(new ChatFindParams("", 1))).hits[0]?.chatId);
  }

  @TestMethod
  public async searchesMessageTextThroughItsIndexKeptInStepWithEachInsertUpdateAndDelete(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createConversationAsync(project, "Fix toMiles in distance.js");
    const other = await host.createConversationAsync(project, "Notes");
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
      const result = await host.conversations.searchMessagesAsync(new ConversationSearchParams(query, limit));
      return `${result.total}:${result.hits.map(t => t.messageId).join(",")}`;
    };
    const first = async (query: string): Promise<MessageSearchHit | undefined> => (await host.conversations.searchMessagesAsync(new ConversationSearchParams(query, 10))).hits[0];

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
    await host.conversations.deleteAsync(new ConversationIdParams(chat.id));

    Assert.areEqual(JSON.stringify(["0:", "1:m1", "0:"]), JSON.stringify([...updated, await search("terminal")]));
  }

  @TestMethod
  public async indexesAReplyOnceItSettlesLeavingTheIndexAloneWhileItStreamsAndDroppingItWhenItReopens(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync(await host.openProjectAsync(), "Tunnels");
    const detail = (content: string): MessageDetail => new MessageDetail(0, DetailKind.Text, content, null, "t1");
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message("m1", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, [detail("Digging")], provenance, "t1", "t1", null);
    const indexed = async (): Promise<number> => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messageText", [])))
      .reduce((total, t) => total + t.readInteger("count"), 0);
    const found = async (): Promise<number> => (await host.conversations.searchMessagesAsync(new ConversationSearchParams("tunnel", 10))).total;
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
    const chat = await host.createConversationAsync(await host.openProjectAsync(), "Tunnels");
    const message = (id: string, sequence: number, text: string, at: string): Message => new Message(id, chat.id, sequence, MessageAuthor.User, null,
      MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, text, null, at)], null, at, null, at);
    const search = async (query: string): Promise<string> => {
      const result = await host.conversations.searchMessagesAsync(new ConversationSearchParams(query, 3));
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
  public async findsATextShorterThanATrigramAnywhereInEachMessageWhateverItsCaseSoALongerTextNeverFindsMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync(await host.openProjectAsync(), "Doors");
    const texts = ["Open the door", "OPERA tickets", "Привет, мир", "a*b?c[d]", "Hope", "Gate 42, Straße"];
    for (const [i, text] of texts.entries())
      await host.messages.insertAsync(new Message(`m${i + 1}`, chat.id, i, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, text, null, `t${i + 1}`)], null, `t${i + 1}`, null, `t${i + 1}`));
    const search = async (query: string): Promise<string> => {
      const result = await host.conversations.searchMessagesAsync(new ConversationSearchParams(query, 10));
      return `${result.total}:${result.capped}:${result.hits.map(t => t.messageId).join(",")}`;
    };
    const growing = await Promise.all(["o", "op", "ope", "open"].map(async t => (await host.conversations.searchMessagesAsync(new ConversationSearchParams(t, 10))).total));

    Assert.areEqual(JSON.stringify(["3:false:m5,m2,m1", "3:false:m5,m2,m1", "3:false:m5,m2,m1", "1:false:m1", "1:false:m3", "1:false:m3", "1:false:m4", "1:false:m4",
      "1:false:m4", "0:false:", "1:false:m6", "1:false:m6", "Hope"]), JSON.stringify([await search("O"), await search("oP"), await search("OPE"), await search("open"), await search("пр"),
      await search("ПРИ"), await search("*"), await search("?c"), await search("[d"), await search("x"), await search("42"), await search("ßE"),
      (await host.conversations.searchMessagesAsync(new ConversationSearchParams("op", 10))).hits[0]?.snippet]));
    Assert.areEqual(JSON.stringify([3, 3, 3, 1]), JSON.stringify(growing));
  }

  @TestMethod
  public async readsAtMostTheLastTwoThousandIndexRowsForAShortTextAndAnswersTheCapOnceOlderOnesGoUnread(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync(await host.openProjectAsync(), "Fillers");
    const message = (id: string, sequence: number, text: string): Message => new Message(id, chat.id, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t1")], null, "t1", null, "t1");
    const search = async (query: string): Promise<string> => {
      const result = await host.conversations.searchMessagesAsync(new ConversationSearchParams(query, 10));
      return `${result.total}:${result.capped}:${result.hits.map(t => t.messageId).join(",")}`;
    };
    await host.messages.insertAsync(message("old", 0, "qzx is the oldest"));
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (let i = 1; i < Resources.shortSearchRows; i++)
        await host.messages.insertAsync(message(`filler${i}`, i, "plain words"), transaction);
    });
    const atTheBound = await search("qz");
    await host.messages.insertAsync(message("newest", Resources.shortSearchRows, "plain words"));

    Assert.areEqual(JSON.stringify([2000, "1:false:old", "1000:true:", "1:false:old"]),
      JSON.stringify([Resources.shortSearchRows, atTheBound, await search("qz"), await search("qzx")]));
  }

  @TestMethod
  public async foldsAShortTextsCaseAsTheIndexDoesSoAFinalSigmaTheMicroSignTheSharpSOrATitlecaseDigraphFindsWhatALongerTextFinds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync(await host.openProjectAsync(), "Greek");
    const texts = ["λόγος", "took 5 μsec", "GROẞE", "ǅep", "ᾈδη"];
    for (const [i, text] of texts.entries())
      await host.messages.insertAsync(new Message(`m${i + 1}`, chat.id, i, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, text, null, "t1")], null, "t1", null, "t1"));
    const found = async (query: string): Promise<string> => (await host.conversations.searchMessagesAsync(new ConversationSearchParams(query, 10))).hits.map(t => t.messageId).join(",");

    Assert.areEqual(JSON.stringify(["m1", "m1", "m1", "m1", "m2", "m2", "m2", "m2", "m3", "m3", "m4", "m4", "m5"]),
      JSON.stringify(await Promise.all(["Σ", "ΟΣ", "ΓΟΣ", "ΌΓΟΣ", "µ", "µs", "µse", "µsec", "ß", "ße", "ǆ", "ǆe", "ᾀ"].map(found))));
  }

  @TestMethod
  public async centersTheSnippetOnTheMatchWhateverItsCaseOrSpacing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync(await host.openProjectAsync(), "Seasons");
    const text = "İstanbul opens the long first sentence, which pushes the match past the lead. Été  arrives with  the heat, and the terminal stays open all afternoon "
      + "while the build runs and the tests settle into green at last.";
    await host.messages.insertAsync(new Message("m1", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, text, null, "t1")], null,
      "t1", null, "t1"));
    const snippet = async (query: string): Promise<string | undefined> => (await host.conversations.searchMessagesAsync(new ConversationSearchParams(query, 10))).hits[0]?.snippet;

    Assert.areEqual(JSON.stringify(["…, which pushes the match past the lead. Été arrives with the heat, and the terminal stays open all afternoon while the b…",
      "…es the match past the lead. Été arrives with the heat, and the terminal stays open all afternoon while the build runs an…"]),
      JSON.stringify([await snippet("été"), await snippet("with  the")]));
  }

  @TestMethod
  public async givesEachChatWhoseSettingsNameNoProviderTheProviderFoundForTheirKindAndKeepsEveryOtherChoice(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Reviews", provider.id, Harness.Provider, null, null));
    const settings = (kind: string): RequestedSettings => new RequestedSettings(kind, "m1", null);
    const chats: Conversation[] = [];
    for (const title of ["None", "Other", "Named", "Teammate", "Unchosen"])
      chats.push(await host.createConversationAsync(project, title));
    const [none, other, named, teammate, unchosen] = chats;
    await host.conversations.setResponderAsync(new ConversationResponderParams(none!.id, new ConversationResponder(null, settings("fake"))));
    await host.conversations.setResponderAsync(new ConversationResponderParams(other!.id, new ConversationResponder(null, settings("other"))));
    await host.conversations.setResponderAsync(new ConversationResponderParams(named!.id, new ConversationResponder(null, settings("fake"), provider.id)));
    await host.conversations.setResponderAsync(new ConversationResponderParams(teammate!.id, new ConversationResponder(bob.id)));
    const updatedAt = (await host.conversations.findAsync(none!.id))!.updatedAt;
    const logged = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    const responder = async (id: string): Promise<string> => {
      const chosen = (await host.conversations.findAsync(id))?.responder ?? null;
      return Object.isNull(chosen) ? "none" : `${chosen.teammateId} ${chosen.requested?.kind} ${chosen.requested?.model} ${chosen.providerId}`;
    };

    const moved = await host.conversations.moveProviderlessAsync(kind => kind === "fake" ? provider.id : null);

    Assert.areEqual(none!.id, moved.map(t => t.id).join(","));
    Assert.areEqual([`null fake m1 ${provider.id}`, "null other m1 null", `null fake m1 ${provider.id}`, `${bob.id} undefined undefined null`, "none"].join(","),
      (await Promise.all([none!.id, other!.id, named!.id, teammate!.id, unchosen!.id].map(responder))).join(","));
    Assert.areEqual(updatedAt, (await host.conversations.findAsync(none!.id))?.updatedAt);
    Assert.areEqual(`${ChangeEntity.Chat} ${none!.id} ${ChangeOperation.Update}`,
      (await host.context.database.changeFeed.readAfterAsync(0)).slice(logged).map(t => `${t.entity} ${t.entityId} ${t.operation}`).join(","));
    Assert.areEqual(0, (await host.conversations.moveProviderlessAsync(kind => kind === "fake" ? provider.id : null)).length);
  }

  @TestMethod
  public async createsAChatWithoutAProjectInAnEmptyFolderOfItsOwnBeforeAnyTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const inProject = await host.createConversationAsync(project);

    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, "Scratch"));

    Assert.isNull(chat.projectId);
    Assert.areEqual(join(host.directory.path, "chats", chat.id), chat.folder);
    Assert.isTrue(existsSync(join(ConversationsServiceTests.folderOf(chat), ".git", "HEAD")));
    Assert.areEqual(0, await host.conversations.countFolderFilesAsync(new ConversationIdParams(chat.id)));
    Assert.isNull(inProject.folder);
    Assert.areEqual(chat.id, (await host.conversations.listAsync(new ConversationListParams(null))).map(t => t.id).join(","));
    Assert.areEqual(chat.id, (await host.conversations.listEmptyAsync(new ConversationListParams(null))).map(t => t.id).join(","));
    Assert.areEqual(inProject.id, (await host.conversations.listAsync(new ConversationListParams(project.id))).map(t => t.id).join(","));
    Assert.areEqual(chat.folder, (await host.conversations.findAsync(chat.id))?.folder);
  }

  @TestMethod
  public async keepsAChatWithoutAProjectAndItsFolderThroughARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    await host.context[Symbol.asyncDispose]();

    await using reopened = await TestDatabase.openAsync(host.directory.path);
    const record = (await reopened.database.connection.queryAsync(new SqlQuery("SELECT projectId, json FROM chats")))[0];

    Assert.isNull(record?.readNullableString("projectId"));
    Assert.areEqual(chat.folder, Conversation.fromJson(JsonReader.parse(record?.readString("json") ?? String.empty).toJson()).folder);
    Assert.isTrue(reopened.chatFolders.exists(chat.id));
  }

  @TestMethod
  public async givesAChatWithoutAProjectTheFolderOfItsIdInTodaysDataFolderWhateverPathItWasStoredWith(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const stale = chat.withFolder(join(host.directory.path, "moved", "chats", chat.id));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chats SET json = ? WHERE id = ?", [JSON.stringify(stale.toJson()), chat.id]));

    Assert.areEqual(join(host.directory.path, "chats", chat.id), (await host.conversations.findAsync(chat.id))?.folder);
    Assert.areEqual(chat.folder, (await host.conversations.listAsync(new ConversationListParams(null)))[0]?.folder);
  }

  @TestMethod
  public async renamesAChatWithoutAProjectAndKeepsItWithoutOneInItsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);

    const renamed = await host.conversations.renameAsync(new ConversationRenameParams(chat.id, "Scratch"));

    Assert.areEqual(`Scratch null ${folder}`, `${renamed.title} ${renamed.projectId} ${renamed.folder}`);
    Assert.areEqual("Scratch", (await host.conversations.listAsync(new ConversationListParams(null))).map(t => t.title).join());
    Assert.areEqual(folder, (await host.conversations.findAsync(chat.id))?.folder);
    Assert.isTrue(existsSync(join(folder, ".git", "HEAD")));
  }

  @TestMethod
  public async movesAChatIntoAProjectCopyingItsFilesSoTheNextTurnRunsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    mkdirSync(join(ConversationsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "src", "main.ts"), "code");

    const moved = Conversation.fromJson(await ConversationsServiceTests.succeedAsync(host, MethodName.ChatMove,
      new ConversationMoveParams(chat.id, project.id).toJson()));
    await host.engine.sendAsync(await ConversationsServiceTests.paramsAsync(host, chat.id, "Next"));
    await host.engine.waitForIdle();

    Assert.areEqual(project.id, moved.projectId);
    Assert.isNull(moved.folder);
    Assert.areEqual("code", readFileSync(join(project.rootPath, "src", "main.ts"), "utf8"));
    Assert.isFalse(existsSync(join(project.rootPath, ".git")));
    Assert.isFalse(existsSync(ConversationsServiceTests.folderOf(chat)));
    Assert.areEqual(`${chat.id} ${chat.folder}`, `${host.checkpoints.deletes[0]?.folder.identity} ${host.checkpoints.deletes[0]?.folder.path}`);
    Assert.areEqual(project.rootPath, host.adapter.requests[0]?.workingDirectory);
    Assert.areEqual(0, await host.conversations.countFolderFilesAsync(new ConversationIdParams(chat.id)));
  }

  @TestMethod
  public async refusesTheWholeMoveWhenTheProjectHoldsAFileOfTheSameNameAndKeepsTheChatWhereItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    writeFileSync(join(project.rootPath, "a.txt"), "theirs");
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "a.txt"), "ours");
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "b.txt"), "ours");

    const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ConversationMoveParams(chat.id, project.id).toJson()));

    Assert.areEqual(ErrorCode.Conflict, refused.info?.name);
    Assert.areEqual("a.txt", refused.info?.arguments.join(","));
    Assert.areEqual("theirs", readFileSync(join(project.rootPath, "a.txt"), "utf8"));
    Assert.isFalse(existsSync(join(project.rootPath, "b.txt")));
    Assert.isNull((await host.conversations.findAsync(chat.id))?.projectId);
    Assert.areEqual(2, await host.conversations.countFolderFilesAsync(new ConversationIdParams(chat.id)));
    Assert.areEqual(0, host.checkpoints.deletes.length);
  }

  @TestMethod
  public async answersOtherRequestsDuringAMovesCopyAndRefusesAnotherMoveOrADeleteOfThatChatUntilItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const other = await host.openProjectAsync("beta");
    mkdirSync(project.rootPath, { recursive: true });
    mkdirSync(other.rootPath, { recursive: true });
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "a.txt"), "ours");
    using copy = ConversationsServiceTests.holdCopy(join(project.rootPath, "a.txt"));

    const moving = host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ConversationMoveParams(chat.id, project.id).toJson()));
    await copy.reached;
    const listed = await ConversationsServiceTests.listAsync(host, MethodName.ChatList);
    const movedElsewhere = await host.dispatcher.dispatch(new Request("r2", MethodName.ChatMove, new ConversationMoveParams(chat.id, other.id).toJson()));
    const deleted = await host.dispatcher.dispatch(new Request("r3", MethodName.ChatDelete, new ConversationIdParams(chat.id).toJson()));
    copy.release();
    const moved = await moving;

    Assert.areEqual(chat.id, listed.map(t => t.id).join(","));
    Assert.areEqual(`${ErrorCode.Conflict} ${ErrorCode.Conflict}`, `${movedElsewhere.info?.name} ${deleted.info?.name}`);
    Assert.isFalse(moved.hasErrors);
    Assert.areEqual(project.id, (await host.conversations.findAsync(chat.id))?.projectId);
    Assert.areEqual("ours", readFileSync(join(project.rootPath, "a.txt"), "utf8"));
    Assert.areEqual(0, readdirSync(other.rootPath).length);
  }

  @TestMethod
  public async removesWhatTheCopyMadeAndLeavesTheChatWhereItWasWhenTheProjectIsForgottenDuringTheCopy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    writeFileSync(join(project.rootPath, "kept.txt"), "theirs");
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "a.txt"), "ours");
    mkdirSync(join(ConversationsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "src", "b.txt"), "ours");
    using copy = ConversationsServiceTests.holdCopy(join(project.rootPath, "src", "b.txt"));

    const moving = host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ConversationMoveParams(chat.id, project.id).toJson()));
    await copy.reached;
    const copiedBefore = readdirSync(project.rootPath).sort().join(",");
    await ConversationsServiceTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());
    copy.release();
    const refused = await moving;

    copy[Symbol.dispose]();
    const other = await host.openProjectAsync("beta");
    mkdirSync(other.rootPath, { recursive: true });
    const counted = await host.conversations.countFolderFilesAsync(new ConversationIdParams(chat.id));
    const deletes = host.checkpoints.deletes.length;
    const moved = Conversation.fromJson(await ConversationsServiceTests.succeedAsync(host, MethodName.ChatMove, new ConversationMoveParams(chat.id, other.id).toJson()));

    Assert.areEqual("a.txt,kept.txt,src", copiedBefore);
    Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    Assert.areEqual("kept.txt", readdirSync(project.rootPath).join(","));
    Assert.areEqual(`2 0 ${other.id}`, `${counted} ${deletes} ${moved.projectId}`);
    Assert.areEqual("ours", readFileSync(join(other.rootPath, "src", "b.txt"), "utf8"));
    host.context.projectActivity.requireIdle(project.rootPath);
  }

  @TestMethod
  public async removesWhatACopyThatFailedMadeSoAnotherMoveOfTheChatSucceeds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    mkdirSync(project.rootPath, { recursive: true });
    writeFileSync(join(project.rootPath, "kept.txt"), "theirs");
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "a.txt"), "ours");
    mkdirSync(join(ConversationsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "src", "b.txt"), "ours");
    const refused = await ConversationsServiceTests.withFailingCopy(join(project.rootPath, "src", "b.txt"),
      () => host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ConversationMoveParams(chat.id, project.id).toJson())));
    const left = readdirSync(project.rootPath).join(",");
    const unchanged = (await host.conversations.findAsync(chat.id))?.projectId ?? null;

    const moved = Conversation.fromJson(await ConversationsServiceTests.succeedAsync(host, MethodName.ChatMove, new ConversationMoveParams(chat.id, project.id).toJson()));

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
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "a.txt"), "ours");
    mkdirSync(join(ConversationsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "src", "b.txt"), "ours");
    const stuck = join(project.rootPath, "a.txt");
    using copy = ConversationsServiceTests.holdCopy(join(project.rootPath, "src", "b.txt"));
    using removal = ConversationsServiceTests.failRemoval(stuck);

    const moving = host.dispatcher.dispatch(new Request("r1", MethodName.ChatMove, new ConversationMoveParams(chat.id, project.id).toJson()));
    await copy.reached;
    await host.messages.insertAsync(new Message("m1", chat.id, 0, MessageAuthor.User, null, MessageStatus.Running, [], null, new Date().toISOString(), null, null));
    copy.release();
    const refused = await moving;
    removal[Symbol.dispose]();

    Assert.areEqual(ErrorCode.Conflict, refused.info?.name);
    Assert.areEqual("a.txt", readdirSync(project.rootPath).join(","));
    Assert.isNull((await host.conversations.findAsync(chat.id))?.projectId);
    Assert.areEqual(Resources.formatMoveCopiesKept(chat.id, [stuck]), host.log.lines.join("\n"));
  }

  @TestMethod
  public async refusesAMoveOrADeleteWhileAReplyRunsInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "a.txt"), "ours");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(await ConversationsServiceTests.paramsAsync(host, chat.id, "Wait"));
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.adapter.requested(1);
    try {
      const move = await Assert.throwsAsync(() => host.conversations.moveAsync(new ConversationMoveParams(chat.id, project.id)), ServiceException);
      const deletion = await Assert.throwsAsync(() => host.conversations.deleteAsync(new ConversationIdParams(chat.id)), ServiceException);

      Assert.areEqual(`${ErrorCode.Conflict} ${ErrorCode.Conflict}`, `${move.info.name} ${deletion.info.name}`);
      Assert.isFalse(existsSync(join(project.rootPath, "a.txt")));
      Assert.isTrue(existsSync(join(ConversationsServiceTests.folderOf(chat), "a.txt")));
    }
    finally {
      await host.engine.cancelAsync(new MessageIdParams(reply.id));
      await host.engine.waitForIdle();
    }
  }

  @TestMethod
  public async countsTheFilesOfAChatsFolderAndNoneForAChatInAProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "a.txt"), "a");
    mkdirSync(join(ConversationsServiceTests.folderOf(chat), "src"));
    writeFileSync(join(ConversationsServiceTests.folderOf(chat), "src", "b.txt"), "b");

    const count = await ConversationsServiceTests.succeedAsync(host, MethodName.ChatFolderCount, new ConversationIdParams(chat.id).toJson());
    const none = await ConversationsServiceTests.succeedAsync(host, MethodName.ChatFolderCount, new ConversationIdParams((await host.createConversationAsync()).id).toJson());
    const missing = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatFolderCount, new ConversationIdParams("missing").toJson()));

    Assert.areEqual("2 0", `${String(count)} ${String(none)}`);
    Assert.areEqual(ErrorCode.NotFound, missing.info?.name);
  }

  @TestMethod
  public async listsTheChatsWithoutAProjectThroughTheDispatcher(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    await host.createConversationAsync();

    const listed = await ConversationsServiceTests.listAsync(host, MethodName.ChatList);
    const empty = await ConversationsServiceTests.listAsync(host, MethodName.ChatListEmpty);

    Assert.areEqual(chat.id, listed.map(t => t.id).join(","));
    Assert.areEqual(chat.id, empty.map(t => t.id).join(","));
  }

  private static async paramsAsync(host: CoreHost, conversationId: string, text: string): Promise<MessageSendParams> {
    return new MessageSendParams(conversationId, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static folderOf(chat: Conversation): string {
    const folder = chat.folder;
    Assert.isNotNull(folder);
    return folder;
  }

  private static async listAsync(host: CoreHost, method: MethodName): Promise<readonly Conversation[]> {
    const listed = await ConversationsServiceTests.succeedAsync(host, method, new ConversationListParams(null).toJson());
    return JsonReader.fromValue({ chats: listed }).readObjectArray("chats").map(t => Conversation.fromJson(t.toJson()));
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

  private static async attachAsync(host: CoreHost, chatId: string, folder: string): Promise<Conversation> {
    return Conversation.fromJson(await ConversationsServiceTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chatId, folder).toJson()));
  }

  private static async listAttachedAsync(host: CoreHost): Promise<string> {
    const listed = await ConversationsServiceTests.succeedAsync(host, MethodName.AttachedFolderList, null);

    return JsonReader.fromValue({ items: listed }).readObjectArray("items").map(t => AttachedFolderState.fromJson(t.toJson()))
      .map(t => `${t.folder} ${t.folderMissing}`).join(",");
  }

  private static attachedChanges(host: CoreHost): string[] {
    return host.listener.events.filter(t => t.name === EventName.AttachedFolderChanged).map(t => AttachedFolderState.fromJson(t.payload))
      .map(t => `${t.folder} ${t.folderMissing}`);
  }
}
