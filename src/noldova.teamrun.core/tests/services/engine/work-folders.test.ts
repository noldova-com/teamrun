/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ServiceException } from "@noldova/teamrun.services";
import { ProjectActivity, Resources, WorkFolder } from "@noldova/teamrun.core";
import {
  ChatFolderAttachParams,
  ChatMissingFolders,
  ChatPlace,
  Chat,
  ChatCreateParams,
  ChatIdParams,
  ChatMoveParams,
  ChatRewindParams,
  type ChatRewindResult,
  DepartmentCreateParams,
  DetailKind,
  ErrorCode,
  EventName,
  Harness,
  MessageSendParams,
  type MessageSendResult,
  MessageStatus,
  MethodName,
  OrganizationChat,
  OrganizationCreateParams,
  OrganizationIdParams,
  OrganizationParent,
  OrganizationUpdateParams,
  Request,
  RequestedSettings,
  SenderEnvironment,
  SubAgentStartParams,
  SubAgentWaitParams,
  type Teammate,
  TeammateCreateParams,
  TeammatePlaceParams
} from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class WorkFoldersTests {
  @TestMethod
  public async addsEachFolderOnceKeepsThemWithTheChatAndGivesThePresentOnesToTheNextTurnBesideTheMainFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const api = WorkFoldersTests.folder(join(host.directory.path, "api"));
    const docs = WorkFoldersTests.folder(join(host.directory.path, "docs"));
    const gone = WorkFoldersTests.folder(join(host.directory.path, "gone"));

    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, gone);
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, docs);
    const again = await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, join(api, "."));
    rmSync(gone, { recursive: true });
    const read = await host.chats.findAsync(chat.id);
    const sent = await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "Look around"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(sent.replies[0]?.id ?? String.empty);

    Assert.areEqual(`${api},${gone},${docs}`, again.extraFolders.join(","));
    Assert.areEqual(`${api},${gone},${docs} true`, `${read?.extraFolders.join(",")} ${read?.edited}`);
    Assert.areEqual(chat.folder, host.adapter.requests.at(0)?.workingDirectory);
    Assert.areEqual(`${api},${docs}`, host.adapter.requests.at(0)?.extraDirectories.join(","));
    Assert.isTrue(host.adapter.requests.at(0)?.instructions?.includes(Resources.formatExtraFoldersNote([api, docs])) === true);
    Assert.areEqual(MessageStatus.Completed, reply?.status);
  }

  @TestMethod
  public async givesASubAgentsTurnOnlyThePresentExtraFoldersAndNamesThemInItsBrief(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const api = WorkFoldersTests.folder(join(host.directory.path, "api"));
    const gone = WorkFoldersTests.folder(join(host.directory.path, "gone"));
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, gone);
    rmSync(gone, { recursive: true });
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "Check"));
    await host.engine.waitForIdle();
    const child = host.adapter.requests.at(1);

    Assert.areEqual(`2 ${api}`, `${host.adapter.requests.length} ${child?.extraDirectories.join(",")}`);
    Assert.isTrue(child?.instructions?.includes(Resources.formatExtraFoldersNote([api])) === true);
  }

  @TestMethod
  public async removesAFolderLeavingItsFilesAndLeavesAChatWithoutThatFolderAsItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const api = WorkFoldersTests.folder(join(host.directory.path, "api"));
    const docs = WorkFoldersTests.folder(join(host.directory.path, "docs"));
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, docs);

    const removed = await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderRemove, chat.id, api);
    const unchanged = await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderRemove, chat.id, join(host.directory.path, "other"));
    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "Docs only"));
    await host.engine.waitForIdle();

    Assert.areEqual(docs, removed.extraFolders.join(","));
    Assert.areEqual(`${docs} ${removed.updatedAt}`, `${unchanged.extraFolders.join(",")} ${unchanged.updatedAt}`);
    Assert.areEqual(docs, host.adapter.requests.at(0)?.extraDirectories.join(","));
    Assert.isTrue(existsSync(api));
  }

  @TestMethod
  public async givesATurnNoExtraFolderThatIsItsMainFolderAndATurnWithoutAnyNoNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = WorkFoldersTests.folder(join(host.directory.path, "site"));
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, site);
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAttach, chat.id, site);

    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "Here"));
    await host.engine.waitForIdle();

    Assert.areEqual(`${site} 0`, `${host.adapter.requests.at(0)?.workingDirectory} ${host.adapter.requests.at(0)?.extraDirectories.length}`);
    Assert.isFalse(host.adapter.requests.at(0)?.instructions?.includes(Resources.formatExtraFoldersNote([site])) ?? true);
  }

  @TestMethod
  public async checksTheExtraFoldersAndNamesTheMissingOnesInTheChatsOrder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const kept = WorkFoldersTests.folder(join(host.directory.path, "kept"));
    const first = WorkFoldersTests.folder(join(host.directory.path, "first"));
    const second = WorkFoldersTests.folder(join(host.directory.path, "second"));
    for (const folder of [first, kept, second])
      await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, folder);
    rmSync(second, { recursive: true });
    rmSync(first, { recursive: true });

    const checked = ChatMissingFolders.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderCheck,
      new ChatIdParams(chat.id).toJson()));
    const empty = await host.chats.createAsync(new ChatCreateParams(null, null));
    const none = ChatMissingFolders.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderCheck,
      new ChatIdParams(empty.id).toJson()));

    Assert.areEqual(`${chat.id} ${first},${second}`, `${checked.chatId} ${checked.missing.join(",")}`);
    Assert.areEqual(0, none.missing.length);
  }

  @TestMethod
  public async refusesAFolderThatIsntAnAbsolutePathToAFolderAndAnUnknownChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = WorkFoldersTests.folder(join(host.directory.path, "site"));

    const refused = [
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, "site").toJson()),
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, join(host.directory.path, "gone")).toJson()),
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams("missing", site).toJson()),
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderRemove, new ChatFolderAttachParams("missing", site).toJson()),
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderCheck, new ChatIdParams("missing").toJson())
    ];

    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound].join(","),
      refused.join(","));
    Assert.areEqual(0, (await host.chats.findAsync(chat.id))?.extraFolders.length);
  }

  @TestMethod
  public async givesAChatInAProjectItsExtraFoldersBesideTheProjectsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const api = WorkFoldersTests.folder(join(host.directory.path, "api"));

    const added = await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "In the project"));
    await host.engine.waitForIdle();

    Assert.areEqual(api, added.extraFolders.join(","));
    Assert.areEqual(api, host.adapter.requests.at(0)?.extraDirectories.join(","));
  }

  @TestMethod
  public async attachesAFolderSoTheNextTurnRunsThereInPlaceCopyingNothingAndKeepsItThroughARead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = WorkFoldersTests.filledFolder(join(host.directory.path, "site"), { "index.html": "<p>home</p>" });
    host.adapter.writeFiles = { "index.html": "<p>new</p>" };

    const before = host.listener.count(EventName.StateInvalidated);
    const attached = await WorkFoldersTests.attachAsync(host, chat.id, site);
    const invalidated = host.listener.count(EventName.StateInvalidated) - before;
    const read = await host.chats.findAsync(chat.id);
    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "Edit the page"));
    await host.engine.waitForIdle();

    Assert.areEqual(`${site} ${site} true`, `${attached.attachedFolder} ${attached.folder} ${attached.edited}`);
    Assert.areEqual(`${site} ${site}`, `${read?.attachedFolder} ${read?.folder}`);
    Assert.areEqual(site, host.adapter.requests[0]?.workingDirectory);
    Assert.areEqual("<p>new</p>", readFileSync(join(site, "index.html"), "utf8"));
    Assert.areEqual("index.html", readdirSync(site).join(","));
    Assert.areEqual(0, await host.chats.countFolderFilesAsync(new ChatIdParams(chat.id)));
    Assert.areEqual(`${WorkFolder.attached(site).id} ${site}`, `${host.checkpoints.captures[0]?.folder.identity} ${host.checkpoints.captures[0]?.folder.path}`);
    Assert.areEqual(1, invalidated);
  }

  @TestMethod
  public async replacesAndDetachesTheFolderSoEachNextTurnRunsInTheChosenFolderOrTheChatsOwnAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const first = WorkFoldersTests.filledFolder(join(host.directory.path, "first"), {});
    const second = WorkFoldersTests.filledFolder(join(host.directory.path, "second"), { "kept.txt": "kept" });
    await WorkFoldersTests.attachAsync(host, chat.id, first);

    const replaced = await WorkFoldersTests.attachAsync(host, chat.id, second);
    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "There"));
    await host.engine.waitForIdle();
    const detached = Chat.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(chat.id, second).toJson()));
    const again = Chat.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(chat.id, second).toJson()));
    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "Home"));
    await host.engine.waitForIdle();

    Assert.areEqual(`${second} ${second}`, `${replaced.attachedFolder} ${replaced.folder}`);
    Assert.areEqual(`null ${chat.folder}`, `${detached.attachedFolder} ${detached.folder}`);
    Assert.areEqual(`null ${chat.folder}`, `${again.attachedFolder} ${again.folder}`);
    Assert.areEqual(`${second},${chat.folder}`, host.adapter.requests.map(t => t.workingDirectory).join(","));
    Assert.areEqual("kept", readFileSync(join(second, "kept.txt"), "utf8"));
    Assert.isTrue(existsSync(first));
  }

  @TestMethod
  public async letsAnotherChatsTurnStartInTheFolderWhileItsAttachIsChecked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = WorkFoldersTests.filledFolder(join(host.directory.path, "site"), {});
    await WorkFoldersTests.attachAsync(host, other.id, site);
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;

    let admitted: number;
    let attached: Chat;
    let sent: MessageSendResult;
    try {
      const attaching = host.chats.attachFolderAsync(new ChatFolderAttachParams(chat.id, site), t => host.projects.checkFolderAsync(t, null));
      await host.until("the held folder check", () => host.folderStat.paths.length > before);
      sent = await WorkFoldersTests.askAsync(host, other.id, "Meanwhile");
      await host.adapter.requested(1);
      admitted = host.adapter.requests.length;
      host.folderStat.release(site, true);
      attached = await attaching;
      await host.engine.waitForIdle();
    }
    finally {
      host.folderStat.release(site, true);
    }

    Assert.areEqual(1, admitted);
    Assert.areEqual(site, attached.attachedFolder);
    Assert.areEqual(site, host.adapter.requests[0]?.workingDirectory);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(sent.replies[0]?.id ?? String.empty))?.status);
  }

  @TestMethod
  public async attachesAFolderAtOnceWhileAnotherChatsReplyRunsThereAndBothChatsRepliesKeepTheirCheckpoints(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = WorkFoldersTests.filledFolder(join(host.directory.path, "site"), { "index.html": "<p>home</p>" });
    await WorkFoldersTests.attachAsync(host, other.id, site);
    const turn = Promise.withResolvers<undefined>();
    host.adapter.holdTurn = () => turn.promise;
    let running: MessageSendResult;
    let attached: Chat;
    let during: MessageStatus | undefined;
    try {
      running = await WorkFoldersTests.askAsync(host, other.id, "Keep working");
      await host.adapter.requested(1);
      attached = await WorkFoldersTests.attachAsync(host, chat.id, site);
      during = (await host.messages.findAsync(running.replies[0]?.id ?? String.empty))?.status;
    }
    finally {
      turn.resolve(undefined);
      await host.engine.waitForIdle();
      host.adapter.holdTurn = null;
    }
    host.adapter.writeFiles = { "index.html": "<p>new</p>" };
    const sent = await WorkFoldersTests.askAsync(host, chat.id, "Edit the page");
    await host.engine.waitForIdle();
    const replies = [running, sent].map(t => t.replies[0]?.id ?? String.empty);
    const statuses = await Promise.all(replies.map(async t => (await host.messages.findAsync(t))?.status));
    const checkpoints = await Promise.all(replies.map(t => host.messages.findCheckpointAsync(t)));

    Assert.areEqual(`${site} ${MessageStatus.Running}`, `${attached.attachedFolder} ${during}`);
    Assert.areEqual(`${MessageStatus.Completed},${MessageStatus.Completed}`, statuses.join(","));
    Assert.areEqual(`${site},${site}`, host.adapter.requests.map(t => t.workingDirectory).join(","));
    Assert.areEqual(`${WorkFolder.attached(site).id},${WorkFolder.attached(site).id}`, host.checkpoints.captures.map(t => t.folder.identity).join(","));
    Assert.isFalse(checkpoints.some(t => Object.isNull(t)));
    Assert.areNotEqual(checkpoints[0], checkpoints[1]);
    Assert.areEqual("<p>new</p>", readFileSync(join(site, "index.html"), "utf8"));
  }

  @TestMethod
  public async waitsForAnotherChatsRewindOfTheFolderAndAttachesItOnceTheRewindEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = WorkFoldersTests.filledFolder(join(host.directory.path, "site"), {});
    await WorkFoldersTests.attachAsync(host, other.id, site);
    host.adapter.writeFiles = { "notes.md": "first\n" };
    await WorkFoldersTests.askAsync(host, other.id, "First");
    await host.engine.waitForIdle();
    host.adapter.writeFiles = { "notes.md": "second\n" };
    const second = await WorkFoldersTests.askAsync(host, other.id, "Second");
    await host.engine.waitForIdle();
    host.checkpoints.holds = "restore";
    const activity = host.context.projectActivity;
    const original = activity.whenReleasedAsync.bind(activity);
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      ChangeSignal.notify();
      return original();
    });

    let before: string | null;
    let rewound: ChatRewindResult;
    let attached: Chat;
    try {
      const rewinding = host.engine.rewindAsync(new ChatRewindParams(other.id, second.sent.id, true));
      await host.until("the restore", () => host.checkpoints.restores.length === 1);
      const attaching = WorkFoldersTests.attachAsync(host, chat.id, site);
      await host.until("the attach's wait", () => waits.mock.callCount() > 0);
      before = (await host.chats.findAsync(chat.id))?.attachedFolder ?? null;
      host.checkpoints.holds = null;
      host.checkpoints.settleHeldRestores(null);
      rewound = await rewinding;
      attached = await attaching;
    }
    finally {
      host.checkpoints.holds = null;
      host.checkpoints.settleHeldRestores(null);
      waits.mock.restore();
    }

    Assert.isNull(before);
    Assert.isNull(rewound.restoreRefusal);
    Assert.areEqual(site, attached.attachedFolder);
    activity.requireIdle(site);
  }

  @TestMethod
  public async holdsEveryFolderOfTheChatAndTheAttachedOneFromTheWaitThroughTheFolderCheckSoNoRewindStartsThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const activity = host.context.projectActivity;
    const ada = await WorkFoldersTests.teammateAsync(host);
    const inherited = WorkFoldersTests.organizationFolder(host, "studio");
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", inherited));
    const opened = await host.engine.openOrganizationChatAsync(new OrganizationChat(studio.id, ada.id));
    const first = WorkFoldersTests.folder(join(host.directory.path, "first"));
    const second = WorkFoldersTests.folder(join(host.directory.path, "second"));
    const scratch = host.context.chatFolders.pathOf(opened.id);
    await WorkFoldersTests.attachAsync(host, opened.id, first);
    host.folderStat.hold(second);
    const before = host.folderStat.paths.length;
    let refused: readonly string[];
    let attached: Chat;
    try {
      const attaching = host.chats.attachFolderAsync(new ChatFolderAttachParams(opened.id, second), t => host.projects.checkFolderAsync(t, null));
      await host.until("the held folder check", () => host.folderStat.paths.length > before);
      refused = [first, inherited, scratch, second].map(t => WorkFoldersTests.rewindRefusal(host, t));
      host.folderStat.release(second, true);
      attached = await attaching;
    }
    finally {
      host.folderStat.release(second, true);
    }

    Assert.areEqual([first, inherited, scratch, second].map(t => Resources.formatProjectBusy(ProjectActivity.rootOf(t))).join("\n"), refused.join("\n"));
    Assert.areEqual(second, attached.attachedFolder);
    activity.requireIdle(host.directory.path);
  }

  @TestMethod
  public async refusesAnAttachADetachAMoveOrADeleteWhileTheFolderAChatInheritsFromItsOrganizationFinishesALateRestore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const activity = host.context.projectActivity;
    const project = await host.openProjectAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const inherited = WorkFoldersTests.organizationFolder(host, "studio");
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", inherited));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, ada.id, OrganizationParent.person, 0));
    const own = await host.engine.openOrganizationChatAsync(new OrganizationChat(studio.id, ada.id));
    const placed = Chat.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatCreate,
      new ChatCreateParams(null, "Plan", null, new ChatPlace(studio.id, OrganizationParent.teammate(ada.id))).toJson()));
    const away = WorkFoldersTests.folder(join(host.directory.path, "away"));
    const site = WorkFoldersTests.folder(join(host.directory.path, "site"));
    await WorkFoldersTests.attachAsync(host, own.id, away);
    const late = activity.enter(inherited);
    let refused: readonly string[];
    try {
      activity.holdForRestore(late);
      refused = await Promise.all([
        host.chats.attachFolderAsync(new ChatFolderAttachParams(placed.id, site), t => host.projects.checkFolderAsync(t, null)),
        host.chats.detachFolderAsync(new ChatFolderAttachParams(own.id, away)),
        host.chats.moveAsync(new ChatMoveParams(placed.id, project.id)),
        host.chats.deleteAsync(new ChatIdParams(placed.id))
      ].map(t => t.then(() => "done", (error: unknown) => error instanceof ServiceException ? `${error.info.name} ${error.message}` : "other")));
    }
    finally {
      activity.leave(late);
    }
    const detached = await host.chats.detachFolderAsync(new ChatFolderAttachParams(own.id, away));

    Assert.areEqual([1, 2, 3, 4].map(() => `${ErrorCode.Conflict} ${Resources.formatRestoreFinishing(ProjectActivity.rootOf(inherited))}`).join("\n"), refused.join("\n"));
    const kept = await host.chats.findAsync(placed.id);
    Assert.areEqual(`null ${inherited}`, `${String(detached.attachedFolder)} ${detached.folder}`);
    Assert.areEqual("null null", `${String(kept?.attachedFolder)} ${String(kept?.projectId)}`);
  }

  @TestMethod
  public async detachesNoFolderTheRequestDoesNotNameWhenAnotherIsAttachedBeforeItOrDuringItsWait(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const first = WorkFoldersTests.folder(join(host.directory.path, "first"));
    const second = WorkFoldersTests.folder(join(host.directory.path, "second"));
    const refusalAsync = (guardAsync?: () => Promise<void>): Promise<string> => host.chats.detachFolderAsync(new ChatFolderAttachParams(chat.id, first), guardAsync)
      .then(() => "done", (error: unknown) => error instanceof ServiceException ? `${error.info.name} ${error.message}` : "other");
    await WorkFoldersTests.attachAsync(host, chat.id, first);

    const during = await refusalAsync(async () => {
      await WorkFoldersTests.attachAsync(host, chat.id, second);
    });
    const before = await refusalAsync();

    const refusal = `${ErrorCode.Conflict} ${Resources.formatFolderNotDetached(first, second)}`;
    Assert.areEqual(`${refusal}|${refusal}`, `${during}|${before}`);
    Assert.areEqual(second, (await host.chats.findAsync(chat.id))?.attachedFolder);
  }

  @TestMethod
  public async detachesAChatOfAnOrganizationWithoutAFolderBackToItsOwnFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", null));
    const opened = await host.engine.openOrganizationChatAsync(new OrganizationChat(studio.id, ada.id));
    const site = WorkFoldersTests.folder(join(host.directory.path, "site"));
    await WorkFoldersTests.attachAsync(host, opened.id, site);

    const detached = await host.chats.detachFolderAsync(new ChatFolderAttachParams(opened.id, site));

    Assert.areEqual(`null ${host.context.chatFolders.pathOf(opened.id)}`, `${String(detached.attachedFolder)} ${detached.folder}`);
  }

  @TestMethod
  @TestData("attach")
  @TestData("detach")
  @TestData("copy")
  @TestData("delete")
  @TestData("move")
  public async startsAChangeAgainFromWhereTheChatIsWhenItMovedDuringTheWaitAndWaitsForARewindThere(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const before = WorkFoldersTests.organizationFolder(host, "before");
    const after = WorkFoldersTests.organizationFolder(host, "after");
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", before));
    const opened = await host.engine.openOrganizationChatAsync(new OrganizationChat(studio.id, ada.id));
    const [project, third] = [await host.openProjectAsync("to"), await host.openProjectAsync("third")];
    const site = WorkFoldersTests.folder(join(host.directory.path, "site"));
    const inProject = await host.createChatAsync(await host.openProjectAsync("from"));
    if (change === "detach")
      await WorkFoldersTests.attachAsync(host, opened.id, site);
    const moveAway = (): Promise<unknown> => change === "move" ? host.chats.moveAsync(new ChatMoveParams(inProject.id, third.id))
      : host.organization.updateOrganizationAsync(new OrganizationUpdateParams(studio.id, "Studio", after));
    const act = async (): Promise<string> => {
      switch (change) {
        case "attach":
          return String((await host.chats.attachFolderAsync(new ChatFolderAttachParams(opened.id, site), t => host.projects.checkFolderAsync(t, null))).attachedFolder);
        case "detach":
          return String((await host.chats.detachFolderAsync(new ChatFolderAttachParams(opened.id, site))).folder);
        case "copy":
          return String((await host.chats.moveAsync(new ChatMoveParams(opened.id, project.id))).projectId);
        case "delete":
          await host.chats.deleteAsync(new ChatIdParams(opened.id));
          return String(await host.chats.findAsync(opened.id));
        default:
          return String((await host.chats.moveAsync(new ChatMoveParams(inProject.id, project.id))).projectId);
      }
    };
    const [first, then] = change === "move" ? [project.rootPath, third.rootPath] : [before, after];

    const done = await WorkFoldersTests.afterMovingDuringTheWaitAsync(host, first, then, act, moveAway);

    const expected = new Map([["attach", site], ["detach", after], ["copy", project.id], ["delete", String(null)], ["move", project.id]]);
    Assert.areEqual(expected.get(change), done);
    host.context.projectActivity.requireIdle(host.directory.path);
  }

  @TestMethod
  public async failsATurnWithoutStartingItsProviderWhenTheAttachedFolderIsGoneCantBeReadOrDoesntAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = WorkFoldersTests.filledFolder(join(host.directory.path, "site"), {});
    await WorkFoldersTests.attachAsync(host, chat.id, site);
    const notes: string[] = [];

    host.folderStat.failNext(site, "EACCES");
    const denied = await WorkFoldersTests.askAsync(host, chat.id, "Denied");
    await host.engine.waitForIdle();
    notes.push(await WorkFoldersTests.noteOfAsync(host, denied));
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;
    const held = await WorkFoldersTests.askAsync(host, chat.id, "Held");
    await host.until("the held folder check", () => host.folderStat.paths.length > before, host.runs());
    host.timer.advance(1_000);
    await host.engine.waitForIdle();
    host.folderStat.release(site, true);
    notes.push(await WorkFoldersTests.noteOfAsync(host, held));
    rmSync(site, { recursive: true });
    const gone = await WorkFoldersTests.askAsync(host, chat.id, "Gone");
    await host.engine.waitForIdle();
    notes.push(await WorkFoldersTests.noteOfAsync(host, gone));

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual([Resources.formatAttachedFolderMissing(site), Resources.formatAttachedFolderUnreachable(site), Resources.formatAttachedFolderMissing(site)]
      .map(t => `${MessageStatus.Failed} ${DetailKind.Error} ${t}`).join("|"), notes.join("|"));
    Assert.isFalse(existsSync(site));
  }

  @TestMethod
  public async runsAnOrganizationChatWithNoFolderOfItsOwnInItsOrganizationsCurrentFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const first = WorkFoldersTests.organizationFolder(host, "first");
    const second = WorkFoldersTests.organizationFolder(host, "second");
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", first));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, ada.id, OrganizationParent.person, 0));
    const chat = new OrganizationChat(studio.id, ada.id);
    const own = await host.engine.openOrganizationChatAsync(chat);

    await WorkFoldersTests.sendAsync(host, chat, "One");
    await host.organization.updateOrganizationAsync(new OrganizationUpdateParams(studio.id, "Studio", second));
    await WorkFoldersTests.sendAsync(host, chat, "Two");
    await host.organization.updateOrganizationAsync(new OrganizationUpdateParams(studio.id, "Studio", null));
    await WorkFoldersTests.sendAsync(host, chat, "Three");

    Assert.areEqual(`${first},${second},${own.folder}`, host.adapter.requests.map(t => t.workingDirectory).join(","));
    Assert.isTrue(host.adapter.requests[0]?.prompt.includes(Resources.organizationNoDepartment) ?? false);
  }

  @TestMethod
  public async runsAChatPlacedInAnOrganizationInTheOrganizationsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const folder = WorkFoldersTests.organizationFolder(host, "placed");
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", folder));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, ada.id, OrganizationParent.person, 0));
    const created = await host.dispatcher.dispatch(new Request("r", MethodName.ChatCreate,
      new ChatCreateParams(null, "Plan", null, new ChatPlace(studio.id, OrganizationParent.teammate(ada.id))).toJson()));
    const chat = Chat.fromJson(created.payload);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "Here", null, null, [], [], ada.id));
    await host.engine.waitForIdle();

    Assert.isFalse(created.hasErrors);
    Assert.areEqual(folder, host.adapter.requests[0]?.workingDirectory);
  }

  @TestMethod
  public async listsForOutsideProgramsTheFolderEachChatsRepliesWorkIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const shared = WorkFoldersTests.organizationFolder(host, "shared");
    const site = WorkFoldersTests.organizationFolder(host, "site");
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", shared));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, ada.id, OrganizationParent.person, 0));
    const own = await host.engine.openOrganizationChatAsync(new OrganizationChat(studio.id, ada.id));
    const placed = Chat.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatCreate,
      new ChatCreateParams(null, "Plan", null, new ChatPlace(studio.id, OrganizationParent.teammate(ada.id))).toJson()));
    const listed: string[] = [];
    const sendAsync = async (chatId: string): Promise<void> => {
      await host.engine.sendAsync(new MessageSendParams(chatId, "Here", null, null, [], [], ada.id));
      await host.engine.waitForIdle();
      listed.push(String((await host.engine.listOutsideChatsAsync()).find(t => t[Resources.outsideIdField] === chatId)?.[Resources.outsideMainFolderField]));
    };

    await sendAsync(own.id);
    await sendAsync(placed.id);
    await WorkFoldersTests.attachAsync(host, own.id, site);
    await sendAsync(own.id);
    await host.chats.detachFolderAsync(new ChatFolderAttachParams(own.id, site));
    await sendAsync(own.id);
    await host.organization.updateOrganizationAsync(new OrganizationUpdateParams(studio.id, "Studio", null));
    await sendAsync(own.id);

    Assert.areEqual([shared, shared, site, shared, own.folder].join("|"), listed.join("|"));
    Assert.areEqual(host.adapter.requests.map(t => t.workingDirectory).join("|"), listed.join("|"));
  }

  @TestMethod
  public async keepsAnOrganizationChatsOwnFolderOverItsOrganizations(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", WorkFoldersTests.organizationFolder(host, "studio")));
    const chat = new OrganizationChat(studio.id, ada.id);
    const opened = await host.engine.openOrganizationChatAsync(chat);
    const own = WorkFoldersTests.organizationFolder(host, "own");
    const attached = await host.dispatcher.dispatch(new Request("r", MethodName.ChatFolderAttach, new ChatFolderAttachParams(opened.id, own).toJson()));

    await WorkFoldersTests.sendAsync(host, chat, "Here");

    Assert.isFalse(attached.hasErrors);
    Assert.areEqual(own, Chat.fromJson(attached.payload).attachedFolder);
    Assert.areEqual(own, host.adapter.requests[0]?.workingDirectory);
  }

  @TestMethod
  public async goesOnInTheOrganizationsFolderWithAChatOfADeletedOrganization(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const folder = WorkFoldersTests.organizationFolder(host, "studio");
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", folder));
    const chat = new OrganizationChat(studio.id, ada.id);
    const opened = await host.engine.openOrganizationChatAsync(chat);
    await host.organization.deleteOrganizationAsync(new OrganizationIdParams(studio.id));

    await host.engine.sendAsync(new MessageSendParams(opened.id, "Still here", null, null, [], [], ada.id));
    await host.engine.waitForIdle();

    Assert.areEqual(folder, host.adapter.requests[0]?.workingDirectory);
    Assert.isFalse(host.adapter.requests[0]?.prompt.includes(Resources.organizationNoDepartment) ?? true);
  }

  @TestMethod
  public async tellsATeammateItsPlaceInTheOrganizationItsChatBelongsTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const type = await host.typeAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", null));
    const studioType = await host.typeAsync(studio.id);
    await host.organization.createAsync(new DepartmentCreateParams(Resources.defaultOrganizationId, "Design", type, OrganizationParent.person, ada.id));
    await host.organization.createAsync(new DepartmentCreateParams(studio.id, "Art", studioType, OrganizationParent.person, ada.id));

    await WorkFoldersTests.sendAsync(host, new OrganizationChat(studio.id, ada.id), "Status?");
    await WorkFoldersTests.sendAsync(host, new OrganizationChat(Resources.defaultOrganizationId, ada.id), "Status?");

    Assert.isTrue(Listed.at(host.adapter.requests, 0).prompt.includes(Resources.formatOrganizationRolePrompt(
      Resources.formatOrganizationRole(Resources.formatOrganizationLeader("Art"), Resources.organizationReportsToPerson, []), "Status?")));
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes(Resources.formatOrganizationRolePrompt(
      Resources.formatOrganizationRole(Resources.formatOrganizationLeader("Design"), Resources.organizationReportsToPerson, []), "Status?")));
  }

  private static rewindRefusal(host: CoreHost, root: string): string {
    const activity = host.context.projectActivity;
    try {
      activity.leave(activity.enter(root));
      return "started";
    }
    catch (error) {
      return error instanceof ServiceException ? error.message : "other";
    }
  }

  private static async afterMovingDuringTheWaitAsync(host: CoreHost, first: string, then: string, actAsync: () => Promise<string>,
    moveAsync: () => Promise<unknown>): Promise<string> {
    const activity = host.context.projectActivity;
    const rewinds = [activity.enter(first)];
    const original = activity.whenReleasedAsync.bind(activity);
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      ChangeSignal.notify();
      return original();
    });
    try {
      const acting = actAsync();
      await host.until("the wait for the first rewind", () => waits.mock.callCount() > 0);
      await moveAsync();
      rewinds.push(activity.enter(then));
      activity.leave(rewinds[0] ?? String.empty);
      await host.until("the wait for the rewind where the chat is now", () => waits.mock.callCount() > 1);
      activity.leave(rewinds[1] ?? String.empty);
      return await acting;
    }
    finally {
      for (const rewind of rewinds)
        activity.leave(rewind);
      waits.mock.restore();
    }
  }

  private static folder(path: string): string {
    mkdirSync(path, { recursive: true });
    return path;
  }

  private static async changeAsync(host: CoreHost, method: MethodName, chatId: string, folder: string): Promise<Chat> {
    return Chat.fromJson(await WorkFoldersTests.succeedAsync(host, method, new ChatFolderAttachParams(chatId, folder).toJson()));
  }

  private static async refusalAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<string> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isTrue(response.hasErrors);
    return response.info?.name ?? String.empty;
  }

  private static async askAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendResult> {
    return await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chatId, text));
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }

  private static filledFolder(path: string, files: Readonly<Record<string, string>>): string {
    mkdirSync(path, { recursive: true });
    for (const [name, content] of Object.entries(files))
      writeFileSync(join(path, name), content);
    return path;
  }

  private static async attachAsync(host: CoreHost, chatId: string, folder: string): Promise<Chat> {
    return Chat.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chatId, folder).toJson()));
  }

  private static async noteOfAsync(host: CoreHost, sent: MessageSendResult): Promise<string> {
    const reply = await host.messages.findAsync(sent.replies[0]?.id ?? String.empty);
    if (Object.isNull(reply))
      throw new Error("The send's reply is not stored.");
    return `${reply.status} ${reply.details.map(t => `${t.kind} ${t.text}`).join()}`;
  }

  private static async teammateAsync(host: CoreHost): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static async sendAsync(host: CoreHost, chat: OrganizationChat, text: string): Promise<void> {
    const opened = await host.engine.openOrganizationChatAsync(chat);
    await host.engine.sendAsync(new MessageSendParams(opened.id, text, null, null, [], [], chat.teammateId));
    await host.engine.waitForIdle();
  }

  private static organizationFolder(host: CoreHost, name: string): string {
    const path = join(host.directory.path, name);
    mkdirSync(path, { recursive: true });
    return path;
  }
}
