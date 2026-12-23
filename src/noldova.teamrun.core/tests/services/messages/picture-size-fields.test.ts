/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, type Message, MessageDetail, MessageListParams, MessageStatus } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";

@TestClass
export class PictureSizeFieldsTests {
  private static readonly addSizes: string = "UPDATE messages SET json = json_set(json, '$.pictureSizes', json(?), "
    + "'$.attachments[0].laterWidth', 120, '$.attachments[0].laterHeight', 60) WHERE id = ?";
  private static readonly sizes: string = JSON.stringify([{ path: "D:\\repo\\sun é \u{1f600}.png", width: 120, height: 60.5 }]);

  @TestMethod
  public async readsAMessageWithThePictureSizesALaterTeamRunSavedAsOneWithoutThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await PictureSizeFieldsTests.savedAsync(host);
    const before = await PictureSizeFieldsTests.listedAsync(host, reply);
    const plain = await OpenReply.readStoredAsync(host.context);

    await PictureSizeFieldsTests.addAsync(host);

    const stored = await OpenReply.readStoredAsync(host.context);
    Assert.isTrue(plain.includes("\"storedValues\""));
    Assert.isTrue(stored.includes("pictureSizes") && stored.includes("laterWidth"));
    Assert.areEqual(before, await PictureSizeFieldsTests.listedAsync(host, reply));
    Assert.areEqual(before, JSON.stringify([reply.toJson()]));
    Assert.isFalse(host.log.lines.some(t => t.includes("couldn't be read whole")));
  }

  @TestMethod
  public async savesAMessageWithThePictureSizesALaterTeamRunSavedWithoutLosingAStep(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await PictureSizeFieldsTests.savedAsync(host);
    const before = await PictureSizeFieldsTests.listedAsync(host, reply);
    const plain = await OpenReply.readStoredAsync(host.context);
    await PictureSizeFieldsTests.addAsync(host);
    const [read] = await host.messages.listAsync(new MessageListParams(reply.chatId, null));
    Assert.isDefined(read);

    await host.messages.updateAsync(read);
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual(plain, await OpenReply.readStoredAsync(host.context));
    Assert.areEqual(before, await PictureSizeFieldsTests.listedAsync(host, reply));
  }

  private static async savedAsync(host: CoreHost): Promise<Message> {
    const reply = (await OpenReply.createAsync(host))
      .withDetail(new MessageDetail(5, DetailKind.Command, "ls", { command: "ls", output: "long é \u{1f600} \"quoted\" ".repeat(400) }, "t"))
      .withDetail(new MessageDetail(6, DetailKind.Note, "Generated image", { storedPath: "/data/images/sun.png", shownWidth: 120, shownHeight: 60 }, "t"))
      .withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    return reply;
  }

  private static async addAsync(host: CoreHost): Promise<void> {
    const changed = await host.context.database.connection.executeAsync(new SqlQuery(PictureSizeFieldsTests.addSizes, [PictureSizeFieldsTests.sizes, OpenReply.ID]));
    Assert.areEqual(1, changed);
  }

  private static async listedAsync(host: CoreHost, reply: Message): Promise<string> {
    return JSON.stringify((await host.messages.listAsync(new MessageListParams(reply.chatId, null))).map(t => t.toJson()));
  }
}
