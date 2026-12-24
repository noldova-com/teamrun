/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert } from "@noldova/context.testing";
import { ApprovalAsk } from "@noldova/teamrun.core";
import { AbilityCell, AbilitySource, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ChatIdParams, EventName, type Message, MessageIdParams, MethodName,
  ProviderAbilities, ProviderAbility, ProviderKind, Request, type Response, WaitingMessagesPayload } from "@noldova/teamrun.protocol";

import { BusyChat } from "./busy-chat.fixture.js";
import type { CoreHost } from "./core-host.fixture.js";
import { Listed } from "./listed.fixture.js";

export class SteeredChat {
  public static async createAsync(host: CoreHost): Promise<BusyChat> {
    const { id, displayName, abilities } = host.adapter.descriptor;
    Assert.isNotNull(abilities);
    host.adapter.descriptor = new ProviderKind(id, displayName, true, false, null, null, false, null, false, null, false, null,
      new ProviderAbilities({ ...abilities.cells, [ProviderAbility.SteerTurn]: AbilityCell.works(AbilitySource.Outside) }));
    return await BusyChat.createAsync(host);
  }

  public static async startAskingAsync(host: CoreHost, chat: BusyChat): Promise<Message> {
    const ask = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null,
      [new ApprovalOption("accept", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    chat.duringTurn = async label => {
      if (label === "a")
        await host.adapter.lastListener?.onApprovalRequested(ask);
    };
    const reply = Listed.at((await chat.startAsync("a")).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    return reply;
  }

  public static async allowAsync(host: CoreHost, reply: Message): Promise<void> {
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
  }

  public static async steerAsync(host: CoreHost, chat: BusyChat, label: string): Promise<Response> {
    return await SteeredChat.dispatchAsync(host, (await chat.replyToAsync(label)).id);
  }

  public static async dispatchAsync(host: CoreHost, replyId: string): Promise<Response> {
    return await host.dispatcher.dispatch(new Request("steer", MethodName.MessageSteer, new MessageIdParams(replyId).toJson()));
  }

  public static async offeredAsync(host: CoreHost, chat: BusyChat): Promise<string> {
    return (await host.engine.listWaitingAsync(new ChatIdParams(chat.home.id))).steerableReplyIds.join();
  }

  public static told(host: CoreHost, chat: BusyChat): string | null {
    return host.listener.events.filter(t => t.name === EventName.WaitingMessagesChanged).map(t => WaitingMessagesPayload.fromJson(t.payload))
      .findLast(t => t.chatId === chat.home.id)?.steerableReplyIds.join() ?? null;
  }

  public static failureOf(response: Response): string {
    return `${response.info?.name} ${response.info?.message}`;
  }
}
