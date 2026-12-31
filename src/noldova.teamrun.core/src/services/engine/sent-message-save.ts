/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Message } from "@noldova/teamrun.protocol";

import type { ISendSave } from "../../interfaces/i-send-save.js";
import type { StoredSend } from "../../models/stored-send.js";

export class SentMessageSave implements ISendSave<StoredSend> {
  private readonly saveAsync: (transaction: SqlTransaction) => Promise<StoredSend>;
  private readonly checkAllowed: () => void;
  private readonly undoAsync: (stored: StoredSend, transaction: SqlTransaction) => Promise<void>;
  private readonly discardFiles: () => void;
  private readonly removeFilesAsync: () => Promise<void>;

  public readonly chatId: string;
  public readonly releaseAsync: null = null;

  public constructor(chatId: string, saveAsync: (transaction: SqlTransaction) => Promise<StoredSend>, checkAllowed: () => void,
    undoAsync: (stored: StoredSend, transaction: SqlTransaction) => Promise<void>, discardFiles: () => void, removeFilesAsync: () => Promise<void>) {
    this.chatId = chatId;
    this.saveAsync = saveAsync;
    this.checkAllowed = checkAllowed;
    this.undoAsync = undoAsync;
    this.discardFiles = discardFiles;
    this.removeFilesAsync = removeFilesAsync;
  }

  public storeAsync(transaction: SqlTransaction): Promise<StoredSend> {
    return this.saveAsync(transaction);
  }

  public requireAllowed(): void {
    this.checkAllowed();
  }

  public repliesOf(stored: StoredSend): readonly Message[] {
    return stored.pending.map(t => t.message);
  }

  public discard(): void {
    this.discardFiles();
  }

  public takeBackAsync(stored: StoredSend, transaction: SqlTransaction): Promise<void> {
    return this.undoAsync(stored, transaction);
  }

  public finishTakeBackAsync(): Promise<void> {
    return this.removeFilesAsync();
  }

  public endTakeBack(): void {
  }
}
