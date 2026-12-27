/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { effect, untracked } from "@angular/core";
import "@noldova/context.core";

import type { ChatStoreService } from "../services/chat-store.service";
import { HiddenKeys } from "./hidden-keys";
import type { WaitingNote } from "./waiting-note";

export class RequestReads {
  public static follow(store: ChatStoreService, notes: () => readonly WaitingNote[]): void {
    effect(() => {
      const waiting = notes();
      store.resyncs();
      untracked(() => {
        for (const { chatId, messageId } of waiting)
          if (!Object.isNull(messageId))
            void store.readReplyApprovals(chatId, messageId);
      });
    });
    RequestReads.followNames(store, notes);
  }

  public static followNames(store: ChatStoreService, notes: () => readonly WaitingNote[]): void {
    effect(() => {
      for (const { chatId, messageId } of notes()) {
        if (Object.isNull(messageId))
          continue;
        const isUnnamed = store.approvalsOf(messageId).map(t => HiddenKeys.terminalIdOf(t))
          .some(t => !Object.isNull(t) && Object.isNull(store.terminalNameOf(chatId, t)));
        if (isUnnamed)
          untracked(() => void store.readTerminalNames(chatId, messageId));
      }
    });
  }
}
