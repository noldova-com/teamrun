/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { MessagesService } from "@noldova/teamrun.core";
import type { Message } from "@noldova/teamrun.protocol";

export class HeldFlush implements Disposable {
  public readonly reached: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly released: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly messages: MessagesService;
  private readonly update: MessagesService["updateAsync"];

  public constructor(messages: MessagesService, holds: (message: Message) => boolean) {
    const update = messages.updateAsync;
    this.messages = messages;
    this.update = update;
    messages.updateAsync = async (message, transaction) => {
      await update.call(messages, message, transaction);
      if (Object.isUndefined(transaction) && holds(message)) {
        this.reached.resolve();
        await this.released.promise;
      }
    };
  }

  public release(): void {
    this.released.resolve();
  }

  public [Symbol.dispose](): void {
    this.messages.updateAsync = this.update;
    this.release();
  }
}
