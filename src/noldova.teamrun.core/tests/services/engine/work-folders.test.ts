/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProjectActivity, Resources, WorkFolder } from "@noldova/teamrun.core";
import {
  ChatFolderAttachParams,
  ChatMissingFolders,
  ChatPlace,
  Conversation,
  ConversationCreateParams,
  ConversationIdParams,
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

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class WorkFoldersTests {
  @TestMethod
  public async addsEachFolderOnceKeepsThemWithTheChatAndGivesThePresentOnesToTheNextTurnBesideTheMainFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const api = WorkFoldersTests.folder(join(host.directory.path, "api"));
    const docs = WorkFoldersTests.folder(join(host.directory.path, "docs"));
    const gone = WorkFoldersTests.folder(join(host.directory.path, "gone"));

    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, gone);
    await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, docs);
    const again = await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, join(api, "."));
    rmSync(gone, { recursive: true });
    const read = await host.conversations.findAsync(chat.id);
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
    const chat = await host.createConversationAsync(project);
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
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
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
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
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
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const kept = WorkFoldersTests.folder(join(host.directory.path, "kept"));
    const first = WorkFoldersTests.folder(join(host.directory.path, "first"));
    const second = WorkFoldersTests.folder(join(host.directory.path, "second"));
    for (const folder of [first, kept, second])
      await WorkFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, folder);
    rmSync(second, { recursive: true });
    rmSync(first, { recursive: true });

    const checked = ChatMissingFolders.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderCheck,
      new ConversationIdParams(chat.id).toJson()));
    const empty = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const none = ChatMissingFolders.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderCheck,
      new ConversationIdParams(empty.id).toJson()));

    Assert.areEqual(`${chat.id} ${first},${second}`, `${checked.chatId} ${checked.missing.join(",")}`);
    Assert.areEqual(0, none.missing.length);
  }

  @TestMethod
  public async refusesAFolderThatIsntAnAbsolutePathToAFolderAndAnUnknownChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = WorkFoldersTests.folder(join(host.directory.path, "site"));

    const refused = [
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, "site").toJson()),
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, join(host.directory.path, "gone")).toJson()),
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams("missing", site).toJson()),
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderRemove, new ChatFolderAttachParams("missing", site).toJson()),
      await WorkFoldersTests.refusalAsync(host, MethodName.ChatFolderCheck, new ConversationIdParams("missing").toJson())
    ];

    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound].join(","),
      refused.join(","));
    Assert.areEqual(0, (await host.conversations.findAsync(chat.id))?.extraFolders.length);
  }

  @TestMethod
  public async givesAChatInAProjectItsExtraFoldersBesideTheProjectsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync();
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
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = WorkFoldersTests.filledFolder(join(host.directory.path, "site"), { "index.html": "<p>home</p>" });
    host.adapter.writeFiles = { "index.html": "<p>new</p>" };

    const before = host.listener.count(EventName.StateInvalidated);
    const attached = await WorkFoldersTests.attachAsync(host, chat.id, site);
    const invalidated = host.listener.count(EventName.StateInvalidated) - before;
    const read = await host.conversations.findAsync(chat.id);
    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "Edit the page"));
    await host.engine.waitForIdle();

    Assert.areEqual(`${site} ${site} true`, `${attached.attachedFolder} ${attached.folder} ${attached.edited}`);
    Assert.areEqual(`${site} ${site}`, `${read?.attachedFolder} ${read?.folder}`);
    Assert.areEqual(site, host.adapter.requests[0]?.workingDirectory);
    Assert.areEqual("<p>new</p>", readFileSync(join(site, "index.html"), "utf8"));
    Assert.areEqual("index.html", readdirSync(site).join(","));
    Assert.areEqual(0, await host.conversations.countFolderFilesAsync(new ConversationIdParams(chat.id)));
    Assert.areEqual(`${WorkFolder.attached(site).id} ${site}`, `${host.checkpoints.captures[0]?.folder.identity} ${host.checkpoints.captures[0]?.folder.path}`);
    Assert.areEqual(1, invalidated);
  }

  @TestMethod
  public async replacesAndDetachesTheFolderSoEachNextTurnRunsInTheChosenFolderOrTheChatsOwnAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const first = WorkFoldersTests.filledFolder(join(host.directory.path, "first"), {});
    const second = WorkFoldersTests.filledFolder(join(host.directory.path, "second"), { "kept.txt": "kept" });
    await WorkFoldersTests.attachAsync(host, chat.id, first);

    const replaced = await WorkFoldersTests.attachAsync(host, chat.id, second);
    await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chat.id, "There"));
    await host.engine.waitForIdle();
    const detached = Conversation.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderDetach, new ConversationIdParams(chat.id).toJson()));
    const again = Conversation.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderDetach, new ConversationIdParams(chat.id).toJson()));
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
  public async refusesAnotherChatsTurnInTheFolderWhileItsAttachIsChecked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const other = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = WorkFoldersTests.filledFolder(join(host.directory.path, "site"), {});
    await WorkFoldersTests.attachAsync(host, other.id, site);
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;

    const attaching = host.conversations.attachFolderAsync(new ChatFolderAttachParams(chat.id, site), t => host.projects.checkFolderAsync(t, null));
    await host.until("the held folder check", () => host.folderStat.paths.length > before);
    const params = await WorkFoldersTests.paramsAsync(host, other.id, "Meanwhile");
    const refused = await Assert.throwsAsync(() => host.engine.sendAsync(params), ServiceException);
    host.folderStat.release(site, true);
    const attached = await attaching;

    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatProjectBusy(ProjectActivity.rootOf(site))}`, `${refused.info.name} ${refused.message}`);
    Assert.areEqual(site, attached.attachedFolder);
    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(0, (await host.messages.listOutlinesAsync(other.id, null)).length);
  }

  @TestMethod
  public async failsATurnWithoutStartingItsProviderWhenTheAttachedFolderIsGoneCantBeReadOrDoesntAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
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
    const created = await host.dispatcher.dispatch(new Request("r", MethodName.ConversationCreate,
      new ConversationCreateParams(null, "Plan", null, new ChatPlace(studio.id, OrganizationParent.teammate(ada.id))).toJson()));
    const chat = Conversation.fromJson(created.payload);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "Here", null, null, [], [], ada.id));
    await host.engine.waitForIdle();

    Assert.isFalse(created.hasErrors);
    Assert.areEqual(folder, host.adapter.requests[0]?.workingDirectory);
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
    Assert.areEqual(own, Conversation.fromJson(attached.payload).attachedFolder);
    Assert.areEqual(own, host.adapter.requests[0]?.workingDirectory);
  }

  @TestMethod
  public async runsAChatOfADeletedOrganizationInItsOwnFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ada = await WorkFoldersTests.teammateAsync(host);
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", WorkFoldersTests.organizationFolder(host, "studio")));
    const chat = new OrganizationChat(studio.id, ada.id);
    const opened = await host.engine.openOrganizationChatAsync(chat);
    await host.organization.deleteOrganizationAsync(new OrganizationIdParams(studio.id));

    await host.engine.sendAsync(new MessageSendParams(opened.id, "Still here", null, null, [], [], ada.id));
    await host.engine.waitForIdle();

    Assert.areEqual(opened.folder, host.adapter.requests[0]?.workingDirectory);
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

  private static folder(path: string): string {
    mkdirSync(path, { recursive: true });
    return path;
  }

  private static async changeAsync(host: CoreHost, method: MethodName, chatId: string, folder: string): Promise<Conversation> {
    return Conversation.fromJson(await WorkFoldersTests.succeedAsync(host, method, new ChatFolderAttachParams(chatId, folder).toJson()));
  }

  private static async refusalAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<string> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isTrue(response.hasErrors);
    return response.info?.name ?? String.empty;
  }

  private static async askAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendResult> {
    return await host.engine.sendAsync(await WorkFoldersTests.paramsAsync(host, chatId, text));
  }

  private static async paramsAsync(host: CoreHost, conversationId: string, text: string): Promise<MessageSendParams> {
    return new MessageSendParams(conversationId, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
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

  private static async attachAsync(host: CoreHost, chatId: string, folder: string): Promise<Conversation> {
    return Conversation.fromJson(await WorkFoldersTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chatId, folder).toJson()));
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
