/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type Chat, type ChatListMark, ChatListPart, ChatListPartParams } from "@noldova/teamrun.protocol";

export class ChatListReading {
  private readonly requestAsync: (parameters: JsonValue) => Promise<JsonValue>;
  private readonly read: Map<string, Chat> = new Map();
  private next: ChatListMark | null = null;

  public readonly projectId: string | null;

  public constructor(projectId: string | null, requestAsync: (parameters: JsonValue) => Promise<JsonValue>) {
    this.projectId = projectId;
    this.requestAsync = requestAsync;
  }

  public get isWhole(): boolean {
    return Object.isNull(this.next);
  }

  public get chats(): readonly Chat[] {
    return [...this.read.values()].sort((a, b) => Number(a.createdAt > b.createdAt) - Number(a.createdAt < b.createdAt));
  }

  public async readFirstAsync(): Promise<void> {
    this.next = await this.readPartAsync(null);
  }

  public async readRestAsync(): Promise<void> {
    if (this.isWhole)
      return;
    while (!Object.isNull(this.next))
      this.next = await this.readPartAsync(this.next);
    await this.readPartAsync(null);
  }

  private async readPartAsync(after: ChatListMark | null): Promise<ChatListMark | null> {
    const part = ChatListPart.fromJson(await this.requestAsync(new ChatListPartParams(this.projectId, after).toJson()));
    for (const chat of part.chats)
      this.read.set(chat.id, chat);
    return part.next;
  }
}
