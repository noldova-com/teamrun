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
import { DetailKind, Message, MessageDetail, MessageListParams, MessageStatus, PictureSize, ShownSize } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";

@TestClass
export class PictureSizeFieldsTests {
  private static readonly addSizes: string = "UPDATE messages SET json = json_set(json, '$.laterSizes', json(?), "
    + "'$.attachments[0].laterWidth', 120, '$.attachments[0].laterHeight', 60) WHERE id = ?";
  private static readonly sizes: string = JSON.stringify([{ path: "D:\\repo\\sun é \u{1f600}.png", width: 120, height: 60.5 }]);

  private static readonly pictures: readonly PictureSize[] = [new PictureSize("D:\\repo\\sun \u00e9 \u{1f600}.png", new ShownSize(120, 60.5))];
  private static readonly storedLength: string = `SELECT storedLength AS value FROM messages WHERE id = '${OpenReply.ID}'`;
  private static readonly changes: string = "SELECT max(sequence) AS value FROM __changes";
  private static readonly uses: string = "SELECT count(*) AS value FROM messageContentUses";
  private static readonly contents: string = "SELECT count(*) AS value FROM messageContents";

  @TestMethod
  public async readsAMessageWithThePictureSizesALaterTeamRunSavedAsOneWithoutThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await PictureSizeFieldsTests.savedAsync(host);
    const before = await PictureSizeFieldsTests.listedAsync(host, reply);
    const plain = await OpenReply.readStoredAsync(host.context);

    await PictureSizeFieldsTests.addAsync(host);

    const stored = await OpenReply.readStoredAsync(host.context);
    Assert.isTrue(plain.includes("\"storedValues\""));
    Assert.isTrue(stored.includes("laterSizes") && stored.includes("laterWidth"));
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

  @TestMethod
  public async addsAReplysPictureSizesOnceAndChangesNothingElseInWhatIsStored(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await PictureSizeFieldsTests.savedAsync(host);
    const plain = await OpenReply.readStoredAsync(host.context);
    const length = await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.storedLength);
    const changes = await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.changes);
    const added = `,"pictureSizes":${JSON.stringify(PictureSizeFieldsTests.pictures.map(t => t.toJson()))}`;

    const isAdded = await host.messages.addPictureSizesAsync(OpenReply.ID, PictureSizeFieldsTests.pictures);
    const isAddedAgain = await host.messages.addPictureSizesAsync(OpenReply.ID, [new PictureSize("/work/other.png", new ShownSize(1, 1))]);

    Assert.areEqual("true false", `${isAdded} ${isAddedAgain}`);
    Assert.isTrue(plain.includes("\"stored"));
    Assert.areEqual(`${plain.slice(0, -1)}${added}}`, await OpenReply.readStoredAsync(host.context));
    Assert.areEqual(length + Buffer.byteLength(added), await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.storedLength));
    Assert.areEqual(changes + 1, await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.changes));
    const listed = await PictureSizeFieldsTests.listedAsync(host, reply);
    Assert.areEqual(`[${JSON.stringify(reply.toJson()).slice(0, -1)}${added}}]`, listed);

    const [read] = await host.messages.listAsync(new MessageListParams(reply.chatId, null));
    Assert.isDefined(read);
    await host.messages.updateAsync(read);
    Assert.areEqual(listed, await PictureSizeFieldsTests.listedAsync(host, reply));
  }

  @TestMethod
  public async keepsThePictureSizesAddedWhileAnEndedReplyIsSavedAgainWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await PictureSizeFieldsTests.savedAsync(host);
    const noted = reply.withDetail(new MessageDetail(7, DetailKind.Note, "Moved to the background", null, "t3"));
    await host.messages.addPictureSizesAsync(OpenReply.ID, PictureSizeFieldsTests.pictures);

    const isSaved = await host.messages.updateEndedAsync(noted);
    const isGoneSaved = await host.messages.updateEndedAsync(Message.fromJson({ ...noted.toJson(), id: "gone" }));

    Assert.areEqual("true false", `${isSaved} ${isGoneSaved}`);
    Assert.areEqual(JSON.stringify([noted.withPictureSizes(PictureSizeFieldsTests.pictures).toJson()]), await PictureSizeFieldsTests.listedAsync(host, reply));
  }

  @TestMethod
  public async leavesADamagedStepAsItIsStoredWhenItAddsThePictureSizes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await PictureSizeFieldsTests.savedAsync(host);
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("UPDATE messages SET json = replace(json, '\"content\":', '\"content\":\"x\",\"was\":') "
      + "WHERE id = ?", [OpenReply.ID]));
    const damaged = await OpenReply.readStoredAsync(host.context);
    const uses = await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.uses);
    const contents = await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.contents);

    Assert.isTrue(await host.messages.addPictureSizesAsync(OpenReply.ID, PictureSizeFieldsTests.pictures));

    Assert.isTrue(damaged.includes("\"was\":"));
    Assert.isTrue((await OpenReply.readStoredAsync(host.context)).startsWith(damaged.slice(0, -1)));
    Assert.areEqual(uses, await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.uses));
    Assert.areEqual(contents, await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.contents));
    Assert.isTrue(uses > 0 && contents > 0);
  }

  @TestMethod
  public async addsNoPictureSizesToAnOpenReplyOrOneThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const before = await PictureSizeFieldsTests.listedAsync(host, reply);
    const changes = await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.changes);

    const isAdded = await host.context.database.connection.runInTransactionAsync(async t => [
      await host.messages.addPictureSizesAsync(OpenReply.ID, PictureSizeFieldsTests.pictures, t),
      await host.messages.addPictureSizesAsync("gone", PictureSizeFieldsTests.pictures, t)
    ]);

    Assert.areEqual("false,false", isAdded.join());
    Assert.areEqual(before, await PictureSizeFieldsTests.listedAsync(host, reply));
    Assert.areEqual(changes, await PictureSizeFieldsTests.numberAsync(host, PictureSizeFieldsTests.changes));
  }

  private static async numberAsync(host: CoreHost, query: string): Promise<number> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery(query));
    Assert.isDefined(record);
    return record.readInteger("value");
  }

  private static async savedAsync(host: CoreHost): Promise<Message> {
    const reply = OpenReply.withSubAgentDone(await OpenReply.createAsync(host))
      .withDetail(new MessageDetail(5, DetailKind.Command, "ls", { command: "ls", output: "long é \u{1f600} \"quoted\" ".repeat(400) }, "t"))
      .withDetail(new MessageDetail(6, DetailKind.Note, "Generated image", { storedPath: "/data/images/sun.png", shownWidth: 120, shownHeight: 60 }, "t"))
      .withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    return reply;
  }

  private static async addAsync(host: CoreHost): Promise<void> {
    const connection = host.context.database.connection;
    const changed = await connection.executeAsync(new SqlQuery(PictureSizeFieldsTests.addSizes, [PictureSizeFieldsTests.sizes, OpenReply.ID]));
    Assert.areEqual(1, changed);
  }

  private static async listedAsync(host: CoreHost, reply: Message): Promise<string> {
    return JSON.stringify((await host.messages.listAsync(new MessageListParams(reply.chatId, null))).map(t => t.toJson()));
  }
}
