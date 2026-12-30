/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Harness, Message, MessageAuthor, MessageDetail, DetailKind, MessageStatus, ObservedSettings, Provenance, RequestedSettings, TeammateCreateParams } from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";

export class LastReplies {
  private readonly host: CoreHost;
  private readonly chatId: string;
  private readonly providerId: string;

  public constructor(host: CoreHost, chatId: string, providerId: string) {
    this.host = host;
    this.chatId = chatId;
    this.providerId = providerId;
  }

  public async createTeammateAsync(name: string): Promise<string> {
    return (await this.host.teammates.createAsync(new TeammateCreateParams(name, null, this.providerId, Harness.Provider, null, null))).id;
  }

  public async saveAsync(sequence: number, teammateId: string, endedAt: string, text: string): Promise<void> {
    const provenance = new Provenance(this.providerId, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await this.host.messages.insertAsync(new Message(`reply-${sequence}`, this.chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t")], provenance, "t", "t", endedAt, [], teammateId, teammateId));
  }

  public async listAsync(): Promise<string> {
    return (await this.host.messages.listTeammateLastRepliesAsync()).map(t => `${t.messageId} ${t.text}${t.providerId === this.providerId ? String.empty : " of another account"}`).sort().join("|");
  }
}
