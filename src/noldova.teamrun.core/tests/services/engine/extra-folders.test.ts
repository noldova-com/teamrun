/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import {
  ChatFolderAttachParams,
  ChatMissingFolders,
  Conversation,
  ConversationCreateParams,
  ConversationIdParams,
  ErrorCode,
  MessageSendParams,
  MessageStatus,
  MethodName,
  Request,
  RequestedSettings,
  SenderEnvironment,
  SubAgentStartParams,
  SubAgentWaitParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ExtraFoldersTests {
  @TestMethod
  public async addsEachFolderOnceKeepsThemWithTheChatAndGivesThePresentOnesToTheNextTurnBesideTheMainFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const api = ExtraFoldersTests.folder(join(host.directory.path, "api"));
    const docs = ExtraFoldersTests.folder(join(host.directory.path, "docs"));
    const gone = ExtraFoldersTests.folder(join(host.directory.path, "gone"));

    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, gone);
    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, docs);
    const again = await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, join(api, "."));
    rmSync(gone, { recursive: true });
    const read = await host.conversations.findAsync(chat.id);
    const sent = await host.engine.sendAsync(await ExtraFoldersTests.paramsAsync(host, chat.id, "Look around"));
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
    const api = ExtraFoldersTests.folder(join(host.directory.path, "api"));
    const gone = ExtraFoldersTests.folder(join(host.directory.path, "gone"));
    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, gone);
    rmSync(gone, { recursive: true });
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    await host.engine.sendAsync(await ExtraFoldersTests.paramsAsync(host, chat.id, "Check"));
    await host.engine.waitForIdle();
    const child = host.adapter.requests.at(1);

    Assert.areEqual(`2 ${api}`, `${host.adapter.requests.length} ${child?.extraDirectories.join(",")}`);
    Assert.isTrue(child?.instructions?.includes(Resources.formatExtraFoldersNote([api])) === true);
  }

  @TestMethod
  public async removesAFolderLeavingItsFilesAndLeavesAChatWithoutThatFolderAsItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const api = ExtraFoldersTests.folder(join(host.directory.path, "api"));
    const docs = ExtraFoldersTests.folder(join(host.directory.path, "docs"));
    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, docs);

    const removed = await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderRemove, chat.id, api);
    const unchanged = await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderRemove, chat.id, join(host.directory.path, "other"));
    await host.engine.sendAsync(await ExtraFoldersTests.paramsAsync(host, chat.id, "Docs only"));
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
    const site = ExtraFoldersTests.folder(join(host.directory.path, "site"));
    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, site);
    await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAttach, chat.id, site);

    await host.engine.sendAsync(await ExtraFoldersTests.paramsAsync(host, chat.id, "Here"));
    await host.engine.waitForIdle();

    Assert.areEqual(`${site} 0`, `${host.adapter.requests.at(0)?.workingDirectory} ${host.adapter.requests.at(0)?.extraDirectories.length}`);
    Assert.isFalse(host.adapter.requests.at(0)?.instructions?.includes(Resources.formatExtraFoldersNote([site])) ?? true);
  }

  @TestMethod
  public async checksTheExtraFoldersAndNamesTheMissingOnesInTheChatsOrder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const kept = ExtraFoldersTests.folder(join(host.directory.path, "kept"));
    const first = ExtraFoldersTests.folder(join(host.directory.path, "first"));
    const second = ExtraFoldersTests.folder(join(host.directory.path, "second"));
    for (const folder of [first, kept, second])
      await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, folder);
    rmSync(second, { recursive: true });
    rmSync(first, { recursive: true });

    const checked = ChatMissingFolders.fromJson(await ExtraFoldersTests.succeedAsync(host, MethodName.ChatFolderCheck, new ConversationIdParams(chat.id).toJson()));
    const empty = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const none = ChatMissingFolders.fromJson(await ExtraFoldersTests.succeedAsync(host, MethodName.ChatFolderCheck, new ConversationIdParams(empty.id).toJson()));

    Assert.areEqual(`${chat.id} ${first},${second}`, `${checked.chatId} ${checked.missing.join(",")}`);
    Assert.areEqual(0, none.missing.length);
  }

  @TestMethod
  public async refusesAFolderThatIsntAnAbsolutePathToAFolderAndAnUnknownChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = ExtraFoldersTests.folder(join(host.directory.path, "site"));
    const refusal = async (method: MethodName, payload: unknown): Promise<string> =>
      (await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)))).info?.name ?? "none";

    const refused = [
      await refusal(MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, "site").toJson()),
      await refusal(MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, join(host.directory.path, "gone")).toJson()),
      await refusal(MethodName.ChatFolderAdd, new ChatFolderAttachParams("missing", site).toJson()),
      await refusal(MethodName.ChatFolderRemove, new ChatFolderAttachParams("missing", site).toJson()),
      await refusal(MethodName.ChatFolderCheck, new ConversationIdParams("missing").toJson())
    ];

    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound].join(","), refused.join(","));
    Assert.areEqual(0, (await host.conversations.findAsync(chat.id))?.extraFolders.length);
  }

  @TestMethod
  public async givesAChatInAProjectItsExtraFoldersBesideTheProjectsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync();
    const api = ExtraFoldersTests.folder(join(host.directory.path, "api"));

    const added = await ExtraFoldersTests.changeAsync(host, MethodName.ChatFolderAdd, chat.id, api);
    await host.engine.sendAsync(await ExtraFoldersTests.paramsAsync(host, chat.id, "In the project"));
    await host.engine.waitForIdle();

    Assert.areEqual(api, added.extraFolders.join(","));
    Assert.areEqual(api, host.adapter.requests.at(0)?.extraDirectories.join(","));
  }

  private static folder(path: string): string {
    mkdirSync(path, { recursive: true });
    return path;
  }

  private static async changeAsync(host: CoreHost, method: MethodName, chatId: string, folder: string): Promise<Conversation> {
    return Conversation.fromJson(await ExtraFoldersTests.succeedAsync(host, method, new ChatFolderAttachParams(chatId, folder).toJson()));
  }

  private static async paramsAsync(host: CoreHost, conversationId: string, text: string): Promise<MessageSendParams> {
    return new MessageSendParams(conversationId, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }
}
