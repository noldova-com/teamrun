/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DetailKind, EventName, Message, MessagePageParams, MessageSendParams, MessageStatus, ReplyAction, RequestedSettings } from "@noldova/teamrun.protocol";
import { Resources } from "@noldova/teamrun.core";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class RepliesThatCannotStartTests {
  @TestMethod
  @TestData("damage", "TeamRun's database is damaged.")
  @TestData("damage in the turn", "TeamRun's database is damaged.")
  @TestData("program", "The provider's turn failed: spawn fake ENOENT")
  @TestData("tools", "No tools today.")
  public async keepTheSentMessageAndShowTheError(reason: string, error: string): Promise<void> {
    const tools = new FakeTurnToolSessions();
    await using host = await CoreHost.createAsync(undefined, undefined, undefined, undefined, undefined, tools);
    const { id: chatId } = await host.createChatAsync();
    await host.engine.sendAsync(await RepliesThatCannotStartTests.paramsAsync(host, chatId, "earlier ".padEnd(3_000, "x")));
    await host.engine.waitForIdle();
    let isSaved = false;
    using _ = new StatementTrap(host.context.database.connection, t => {
      isSaved ||= t.text.startsWith(Resources.insertMessage);
      if (reason === "damage" && isSaved && t.text === Resources.selectResumableSession)
        throw Object.assign(new Error(error), { errcode: 11 });
      return t;
    });
    if (reason === "program")
      host.adapter.failWith = new Error("spawn fake ENOENT");
    else if (reason === "damage in the turn")
      host.adapter.failWith = Object.assign(new Error(error), { errcode: 267 });
    else if (reason === "tools")
      tools.open = () => {
        throw new Error(error);
      };

    await host.engine.sendAsync(await RepliesThatCannotStartTests.paramsAsync(host, chatId, "Is the plan still here?"));
    await Promise.allSettled([host.engine.waitForIdle()]);

    const [sent, reply] = (await host.messages.pageAsync(new MessagePageParams(chatId, null, null, 10))).messages.slice(-2);
    Assert.areEqual("Is the plan still here?", sent?.details[0]?.text);
    Assert.areEqual(`${MessageStatus.Failed} ${DetailKind.Error} ${error}`, `${reply?.status} ${reply?.details.at(-1)?.kind} ${reply?.details.at(-1)?.text}`);
    Assert.areEqual(JSON.stringify(reason.startsWith("damage") ? { action: ReplyAction.RestoreBackup } : null), JSON.stringify(reply?.details.at(-1)?.payload));
    Assert.areEqual(1, host.adapter.requests.length - (["program", "damage in the turn"].includes(reason) ? 1 : 0));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async tellTheWindowOnceTheErrorThatCannotBeSaved(began: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    const params = await RepliesThatCannotStartTests.paramsAsync(host, chatId, "Hello");
    host.adapter.failWith = new Error("spawn fake ENOENT");
    using _ = new StatementTrap(host.context.database.connection, t => t.text === Resources.updateMessage && (!began || host.adapter.requests.length > 0)
      ? new SqlQuery("SELECT nothing") : t);

    const result = await host.engine.sendAsync(params);
    await Promise.allSettled([host.engine.waitForIdle()]);

    const failed = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload))
      .filter(t => t.id === result.replies[0]?.id && t.status === MessageStatus.Failed);
    Assert.areEqual(1, failed.length);
    Assert.areEqual(1, failed.filter(t => t.details.at(-1)?.kind === DetailKind.Error).length);
    Assert.areEqual("Hello", (await host.messages.findAsync(result.sent.id))?.details[0]?.text);
  }

  @TestMethod
  public async keepTheStepsOnScreenWhenTheirSavesStartToFail(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    let isFailing = false;
    host.adapter.detailTexts = ["Looked at the beds.", "Watered the roses."];
    host.adapter.afterDetails = () => {
      isFailing = true;
    };
    using _ = new StatementTrap(host.context.database.connection, t => isFailing && [Resources.updateMessage, Resources.upsertOpenReplyStep].includes(t.text)
      ? new SqlQuery("SELECT nothing") : t);

    const result = await host.engine.sendAsync(await RepliesThatCannotStartTests.paramsAsync(host, chatId, "Hello"));
    await Promise.allSettled([host.engine.waitForIdle()]);

    const failed = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload))
      .filter(t => t.id === result.replies[0]?.id && t.status === MessageStatus.Failed);
    Assert.areEqual(1, failed.length);
    Assert.areEqual("0 Looked at the beds.,1 Watered the roses.,2 The provider's turn failed: near \"nothing\": syntax error",
      failed[0]?.details.map(t => `${t.sequence} ${t.text}`).join());
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }
}
