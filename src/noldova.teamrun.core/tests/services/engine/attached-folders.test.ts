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
  Conversation,
  ConversationCreateParams,
  ConversationIdParams,
  DetailKind,
  ErrorCode,
  EventName,
  MessageSendParams,
  type MessageSendResult,
  MessageStatus,
  MethodName,
  Request,
  RequestedSettings
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class AttachedFoldersTests {
  @TestMethod
  public async attachesAFolderSoTheNextTurnRunsThereInPlaceCopyingNothingAndKeepsItThroughARead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, null));
    const site = AttachedFoldersTests.folder(join(host.directory.path, "site"), { "index.html": "<p>home</p>" });
    host.adapter.writeFiles = { "index.html": "<p>new</p>" };

    const before = host.listener.count(EventName.StateInvalidated);
    const attached = await AttachedFoldersTests.attachAsync(host, chat.id, site);
    const invalidated = host.listener.count(EventName.StateInvalidated) - before;
    const read = await host.conversations.findAsync(chat.id);
    await host.engine.sendAsync(await AttachedFoldersTests.paramsAsync(host, chat.id, "Edit the page"));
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
    const first = AttachedFoldersTests.folder(join(host.directory.path, "first"), {});
    const second = AttachedFoldersTests.folder(join(host.directory.path, "second"), { "kept.txt": "kept" });
    await AttachedFoldersTests.attachAsync(host, chat.id, first);

    const replaced = await AttachedFoldersTests.attachAsync(host, chat.id, second);
    await host.engine.sendAsync(await AttachedFoldersTests.paramsAsync(host, chat.id, "There"));
    await host.engine.waitForIdle();
    const detached = Conversation.fromJson(await AttachedFoldersTests.succeedAsync(host, MethodName.ChatFolderDetach, new ConversationIdParams(chat.id).toJson()));
    const again = Conversation.fromJson(await AttachedFoldersTests.succeedAsync(host, MethodName.ChatFolderDetach, new ConversationIdParams(chat.id).toJson()));
    await host.engine.sendAsync(await AttachedFoldersTests.paramsAsync(host, chat.id, "Home"));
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
    const site = AttachedFoldersTests.folder(join(host.directory.path, "site"), {});
    await AttachedFoldersTests.attachAsync(host, other.id, site);
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;

    const attaching = host.conversations.attachFolderAsync(new ChatFolderAttachParams(chat.id, site), t => host.projects.checkFolderAsync(t, null));
    await host.until("the held folder check", () => host.folderStat.paths.length > before);
    const params = await AttachedFoldersTests.paramsAsync(host, other.id, "Meanwhile");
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
    const site = AttachedFoldersTests.folder(join(host.directory.path, "site"), {});
    await AttachedFoldersTests.attachAsync(host, chat.id, site);
    const notes: string[] = [];
    const sendAsync = async (text: string): Promise<MessageSendResult> => host.engine.sendAsync(await AttachedFoldersTests.paramsAsync(host, chat.id, text));

    host.folderStat.failNext(site, "EACCES");
    const denied = await sendAsync("Denied");
    await host.engine.waitForIdle();
    notes.push(await AttachedFoldersTests.noteOfAsync(host, denied));
    host.folderStat.hold(site);
    const before = host.folderStat.paths.length;
    const held = await sendAsync("Held");
    await host.until("the held folder check", () => host.folderStat.paths.length > before, host.runs());
    host.timer.advance(1_000);
    await host.engine.waitForIdle();
    host.folderStat.release(site, true);
    notes.push(await AttachedFoldersTests.noteOfAsync(host, held));
    rmSync(site, { recursive: true });
    const gone = await sendAsync("Gone");
    await host.engine.waitForIdle();
    notes.push(await AttachedFoldersTests.noteOfAsync(host, gone));

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual([Resources.formatAttachedFolderMissing(site), Resources.formatAttachedFolderUnreachable(site), Resources.formatAttachedFolderMissing(site)]
      .map(t => `${MessageStatus.Failed} ${DetailKind.Error} ${t}`).join("|"), notes.join("|"));
    Assert.isFalse(existsSync(site));
  }

  private static folder(path: string, files: Readonly<Record<string, string>>): string {
    mkdirSync(path, { recursive: true });
    for (const [name, content] of Object.entries(files))
      writeFileSync(join(path, name), content);
    return path;
  }

  private static async attachAsync(host: CoreHost, chatId: string, folder: string): Promise<Conversation> {
    return Conversation.fromJson(await AttachedFoldersTests.succeedAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chatId, folder).toJson()));
  }

  private static async paramsAsync(host: CoreHost, conversationId: string, text: string): Promise<MessageSendParams> {
    return new MessageSendParams(conversationId, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static async noteOfAsync(host: CoreHost, sent: MessageSendResult): Promise<string> {
    const reply = await host.messages.findAsync(sent.replies[0]?.id ?? String.empty);
    if (Object.isNull(reply))
      throw new Error("The send's reply is not stored.");
    return `${reply.status} ${reply.details.map(t => `${t.kind} ${t.text}`).join()}`;
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }
}
