/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type SqlConnection } from "@noldova/context.data.sql";
import type { MessagesService } from "@noldova/teamrun.core";

export class HandOffGap implements Disposable {
  private readonly connection: SqlConnection;
  private readonly messages: MessagesService;
  private readonly runInTransactionAsync: SqlConnection["runInTransactionAsync"];
  private readonly nextSequenceAsync: MessagesService["nextSequenceAsync"];
  private readonly saveAsked: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private held: boolean = false;

  public constructor(connection: SqlConnection, messages: MessagesService, onHeld: () => void) {
    this.connection = connection;
    this.messages = messages;
    this.runInTransactionAsync = connection.runInTransactionAsync;
    this.nextSequenceAsync = messages.nextSequenceAsync;
    const runInTransactionAsync = this.runInTransactionAsync.bind(connection);
    const nextSequenceAsync = this.nextSequenceAsync.bind(messages);
    connection.runInTransactionAsync = async work => {
      if (this.held)
        this.saveAsked.resolve();
      return await runInTransactionAsync(work);
    };
    messages.nextSequenceAsync = async (chatId, transaction) => {
      const sequence = await nextSequenceAsync(chatId, transaction);
      if (this.held || Object.isNullOrUndefined(transaction))
        return sequence;
      this.held = true;
      onHeld();
      await this.saveAsked.promise;
      return sequence;
    };
  }

  public get isHeld(): boolean {
    return this.held;
  }

  public [Symbol.dispose](): void {
    this.connection.runInTransactionAsync = this.runInTransactionAsync;
    this.messages.nextSequenceAsync = this.nextSequenceAsync;
  }
}
