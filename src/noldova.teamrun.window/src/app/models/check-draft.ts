/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { WorkCheck } from "@noldova/teamrun.protocol";

export class CheckDraft {
  public readonly chatId: string;
  public readonly asked: WritableSignal<WorkCheck | null> = signal(null);
  public readonly text: WritableSignal<string> = signal(String.empty);

  public constructor(chatId: string) {
    this.chatId = chatId;
  }

  public drop(): void {
    this.asked.set(null);
    this.text.set(String.empty);
  }
}
