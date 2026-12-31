/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Message, WaitingMessage } from "@noldova/teamrun.protocol";

import type { ISendSave } from "../../interfaces/i-send-save.js";
import { Resources } from "../../resources.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import type { AttachmentStore } from "./attachment-store.js";
import type { WaitingMessages } from "./waiting-messages.js";

export class AddedMessageSave implements ISendSave<WaitingMessage> {
  private readonly added: WaitingMessage;
  private readonly waiting: WaitingMessages;
  private readonly adding: Set<string>;
  private readonly attachments: AttachmentStore;
  private readonly removeFilesAsync: () => Promise<void>;

  public readonly chatId: string;
  public readonly releaseAsync: (stored: WaitingMessage, transaction: SqlTransaction) => Promise<void>;

  public constructor(added: WaitingMessage, waiting: WaitingMessages, adding: Set<string>, attachments: AttachmentStore,
    removeFilesAsync: () => Promise<void>) {
    this.added = added;
    this.waiting = waiting;
    this.adding = adding;
    this.attachments = attachments;
    this.removeFilesAsync = removeFilesAsync;
    this.chatId = added.chatId;
    this.releaseAsync = (stored, transaction) => waiting.updateAsync(stored, transaction);
  }

  public async storeAsync(transaction: SqlTransaction): Promise<WaitingMessage> {
    this.adding.add(this.added.id);
    await this.waiting.addAsync(this.added.withFailure(Resources.waitingMessageNotSent), transaction);
    return this.added;
  }

  public requireAllowed(): void {
  }

  public repliesOf(): readonly Message[] {
    return [];
  }

  public discard(): void {
    this.adding.delete(this.added.id);
    this.attachments.remove(AttachmentNames.waitingFolder(this.chatId, this.added.id));
  }

  public takeBackAsync(stored: WaitingMessage, transaction: SqlTransaction): Promise<void> {
    return this.waiting.removeAsync(stored, transaction);
  }

  public finishTakeBackAsync(): Promise<void> {
    return this.removeFilesAsync();
  }

  public endTakeBack(): void {
    this.adding.delete(this.added.id);
  }
}
