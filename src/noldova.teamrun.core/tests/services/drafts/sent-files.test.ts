/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { existsSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { mock } from "node:test";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  AttachmentInput, ChatIdParams, ChatRewindParams, DraftSaveParams, type MessageSendResult, MessageSendParams, ProjectIdParams, RequestedSettings
} from "@noldova/teamrun.protocol";

import { BusyFileError } from "../../fixtures/busy-file-error.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class SentFilesTests {
  @TestMethod
  @TestData(false)
  @TestData(true)
  public async removesTheSentFilesOfADeletedChatOrAForgottenProjectsChatsAndKeepsAnotherChats(forgets: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const sent = SentFilesTests.pathOf(await SentFilesTests.sendAsync(host, chat.id, "a.txt"));
    const kept = SentFilesTests.pathOf(await SentFilesTests.sendAsync(host, other.id, "b.txt"));

    if (forgets)
      await host.projects.forgetAsync(new ProjectIdParams(project.id));
    else
      await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify([existsSync(sent), existsSync(kept)]));
  }

  @TestMethod
  public async removesTheSentFilesOfTheMessagesARewindRemovesButTheRewoundMessagesOwnWhichItsDraftTakes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = await SentFilesTests.sendAsync(host, chat.id, "a.txt");
    const second = await SentFilesTests.sendAsync(host, chat.id, "b.txt");
    const third = await SentFilesTests.sendAsync(host, chat.id, "c.txt");

    await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, false));

    Assert.areEqual(JSON.stringify([true, true, false]), JSON.stringify([first, second, third].map(t => existsSync(SentFilesTests.pathOf(t)))));
  }

  @TestMethod
  public async keepsEveryFileAtAStartEvenOneNoMessageNames(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = SentFilesTests.pathOf(await SentFilesTests.sendAsync(host, chat.id, "a.txt"));
    const draft = await host.drafts.saveAsync(new DraftSaveParams(chat.id, "Later", [SentFilesTests.upload("b.txt")]));
    const stray = join(dirname(sent), "stray.txt");
    writeFileSync(stray, "left by a crash");

    await host.drafts.sweepAsync();

    Assert.areEqual(JSON.stringify([true, true, true]), JSON.stringify([sent, draft.attachments[0]?.path ?? "", stray].map(t => existsSync(t))));
  }

  @TestMethod
  @TestData("'not json'")
  @TestData("json_remove(json, '$.attachments[0].path')")
  @TestData("json_set(json, '$.attachments[0].path', '')")
  @TestData("json_set(json, '$.attachments[0].path', ' ' || char(9))")
  public async keepsTheFileOfAMessageThatNoLongerNamesItAtAStartAndWhenItsChatIsDeleted(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const result = await SentFilesTests.sendAsync(host, chat.id, "a.txt");
    const sent = SentFilesTests.pathOf(result);
    await host.context.database.connection.executeAsync(new SqlQuery(`UPDATE messages SET json = ${change} WHERE id = ?`, [result.sent.id]));

    await host.drafts.sweepAsync();
    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.drafts.sweepAsync();

    Assert.isTrue(existsSync(sent));
    Assert.areEqual(0, host.log.besidesSessions.length);
  }

  @TestMethod
  public async removesTheRewoundMessagesOwnFileAtTheNextStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = await SentFilesTests.sendAsync(host, chat.id, "a.txt");
    const second = await SentFilesTests.sendAsync(host, chat.id, "b.txt");
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, false));
    const kept = existsSync(SentFilesTests.pathOf(second));

    await host.drafts.sweepAsync();

    Assert.areEqual(JSON.stringify([true, true, false]), JSON.stringify([kept, ...[first, second].map(t => existsSync(SentFilesTests.pathOf(t)))]));
  }

  @TestMethod
  public async logsASentFileRemovalThatFailsOnADeleteARewindOrTheSweep(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const deleted = await host.createChatAsync();
    const rewound = await host.createChatAsync();
    const sent = SentFilesTests.pathOf(await SentFilesTests.sendAsync(host, deleted.id, "a.txt"));
    const target = await SentFilesTests.sendAsync(host, rewound.id, "b.txt");
    const later = SentFilesTests.pathOf(await SentFilesTests.sendAsync(host, rewound.id, "c.txt"));
    const remove = mock.method(fs, "rmSync", (): void => {
      throw new BusyFileError("Simulated busy file", null);
    });
    try {
      syncBuiltinESMExports();
      await host.chats.deleteAsync(new ChatIdParams(deleted.id));
      await host.engine.rewindAsync(new ChatRewindParams(rewound.id, target.sent.id, false));
      await host.drafts.sweepAsync();
    }
    finally {
      remove.mock.restore();
      syncBuiltinESMExports();
    }

    Assert.areEqual([
      `The sent files of the chat ending in "${deleted.id.slice(-12)}" were not removed: EBUSY.`,
      `The sent files of the chat ending in "${rewound.id.slice(-12)}" were not removed: EBUSY.`,
      "Files that go with an earlier delete were not all removed, and the next start tries again: EBUSY."
    ].join("\n"), host.log.besidesSessions.join("\n"));
    Assert.areEqual(JSON.stringify([true, true]), JSON.stringify([existsSync(sent), existsSync(later)]));
    await host.drafts.sweepAsync();
    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify([existsSync(sent), existsSync(later)]));
  }

  private static async sendAsync(host: CoreHost, chatId: string, name: string): Promise<MessageSendResult> {
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Look", null, null, [SentFilesTests.upload(name)]),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    return sent;
  }

  private static pathOf(sent: MessageSendResult): string {
    const [attachment] = sent.sent.attachments;
    Assert.isDefined(attachment);
    return attachment.path;
  }

  private static upload(name: string): AttachmentInput {
    return new AttachmentInput(name, "text/plain", Buffer.from(name).toString("base64"), null);
  }
}
