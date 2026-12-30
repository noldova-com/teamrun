/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Type } from "@angular/core";

import { Resources } from "../../resources";
import type { ConversationComponent } from "../components/conversation/conversation.component";
import type { ChatStoreService } from "./chat-store.service";
import type { ClockService } from "./clock.service";

export class ConversationLoader {
  private readonly store: ChatStoreService;
  private readonly clock: ClockService;

  public constructor(store: ChatStoreService, clock: ClockService) {
    this.store = store;
    this.clock = clock;
  }

  public async loadAsync(): Promise<Type<ConversationComponent>> {
    return (await import("../components/conversation/conversation.component")).ConversationComponent;
  }

  public whenReady(instance: string | undefined): void | Promise<void> {
    const read = this.store.openingReadAsync(instance);
    if (Object.isUndefined(read))
      return;
    return new Promise(resolve => {
      const stopWait = this.clock.after(Resources.openingReadPatienceMilliseconds, resolve);
      void read.finally(stopWait).then(resolve);
    });
  }
}
