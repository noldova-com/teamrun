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
    const [module] = await Promise.all([import("../components/conversation/conversation.component"), this.waitForOpeningAsync()]);
    return module.ConversationComponent;
  }

  private waitForOpeningAsync(): Promise<void> {
    return new Promise(resolve => {
      const stopWait = this.clock.after(Resources.openingReadPatienceMilliseconds, resolve);
      void this.store.openingReadAsync().finally(stopWait).then(resolve);
    });
  }
}
