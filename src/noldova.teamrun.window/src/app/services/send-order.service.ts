/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import { SendPlace } from "../models/send-place";
import type { ChatStoreService } from "./chat-store.service";

export class SendOrderService {
  private static readonly services: WeakMap<ChatStoreService, SendOrderService> = new WeakMap();

  private readonly store: ChatStoreService;
  private readonly opened: Map<string, string> = new Map();
  private readonly last: Map<string, Promise<void>> = new Map();

  private constructor(store: ChatStoreService) {
    this.store = store;
  }

  public static of(store: ChatStoreService): SendOrderService {
    const service = SendOrderService.services.get(store) ?? new SendOrderService(store);
    SendOrderService.services.set(store, service);
    return service;
  }

  public noteOpened(chatId: string, organizationId: string, teammateId: string): void {
    this.opened.set(chatId, Resources.formatOrganizationChatKey(organizationId, teammateId));
  }

  public reserve(chatId: string): SendPlace {
    const chat = this.store.conversation(chatId)?.organizationChat;
    return Object.isNullOrUndefined(chat) ? this.take(this.opened.get(chatId) ?? chatId) : this.reserveOf(chat.organizationId, chat.teammateId);
  }

  public reserveOf(organizationId: string, teammateId: string): SendPlace {
    return this.take(Resources.formatOrganizationChatKey(organizationId, teammateId));
  }

  private take(key: string): SendPlace {
    const place = new SendPlace(this.last.get(key) ?? null);
    this.last.set(key, place.left);
    void place.left.then(() => {
      if (this.last.get(key) === place.left)
        this.last.delete(key);
    });
    return place;
  }
}
