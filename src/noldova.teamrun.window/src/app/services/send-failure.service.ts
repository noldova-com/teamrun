/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

import type { ChatStoreService } from "./chat-store.service";

export class SendFailureService {
  private static readonly services: WeakMap<ChatStoreService, SendFailureService> = new WeakMap();

  private readonly failures: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());

  public static of(store: ChatStoreService): SendFailureService {
    const service = SendFailureService.services.get(store) ?? new SendFailureService();
    SendFailureService.services.set(store, service);
    return service;
  }

  public failureOf(conversationId: string): string | null {
    return this.failures().get(conversationId) ?? null;
  }

  public note(conversationId: string, failure: string): void {
    this.failures.update(t => new Map(t).set(conversationId, failure));
  }

  public clear(conversationId: string): void {
    this.failures.update(t => new Map([...t].filter(([other]) => other !== conversationId)));
  }
}
