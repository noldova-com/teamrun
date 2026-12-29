/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, effect, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal, signal, untracked } from "@angular/core";
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import type { Chat } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ChatStoreService } from "../../services/chat-store.service";

@Component({
  selector: "nol-teamrun-archived-note",
  imports: [ButtonComponent],
  templateUrl: "./archived-note.component.html",
  styleUrls: ["../gutter-inset.css", "./archived-note.component.css"]
})
export class ArchivedNoteComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly isOnScreen: Signal<boolean> = inject(WindowPartTokens.shown, { optional: true }) ?? signal(true);
  private readonly chat: Signal<Chat | null> = computed(() => {
    const chatId = this.chatId();
    return Object.isNull(chatId) ? null : this.store.conversation(chatId);
  });

  public readonly chatId: InputSignal<string | null> = input.required<string | null>();
  public readonly ended: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly isArchived: Signal<boolean> = computed(() => this.chat()?.isArchived === true);

  public constructor() {
    effect(() => {
      const chat = this.chat();
      if (this.isOnScreen() && !Object.isNull(chat) && chat.archive?.hasNews === true)
        untracked(() => void this.store.seeArchivedAsync(chat.id));
    });
  }

  protected async unarchiveAsync(): Promise<void> {
    const chat = this.chat();
    if (!Object.isNull(chat) && await this.store.unarchiveConversation(chat.id))
      this.ended.emit();
  }
}
