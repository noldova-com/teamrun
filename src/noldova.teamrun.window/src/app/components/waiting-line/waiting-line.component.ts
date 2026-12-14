/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { formatDate } from "@angular/common";
import { Component, computed, inject, input, type InputSignal, LOCALE_ID, type Signal } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { Chat } from "@noldova/teamrun.protocol";

import { Resources } from "../../../resources";
import type { WaitingNote } from "../../models/waiting-note";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";

@Component({
  selector: "nol-teamrun-waiting-line",
  templateUrl: "./waiting-line.component.html",
  styleUrls: ["../column.css", "../note-line.css", "./waiting-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class WaitingLineComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly locale: string = inject(LOCALE_ID);

  public readonly note: InputSignal<WaitingNote> = input.required<WaitingNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly chat: Signal<Chat | null> = computed(() => this.store.conversation(this.note().chatId));
  protected readonly isWaiting: Signal<boolean> = computed(() => {
    const { messageId } = this.note();
    return !Object.isNull(messageId) && this.store.pendingApprovalsOf(messageId).length > 0;
  });
  protected readonly glyph: Signal<string> = computed(() => this.isWaiting() ? Resources.waitingGlyph : Resources.usageStoppedGlyph);
  protected readonly text: Signal<string> = computed(() => {
    const teammateId = this.chat()?.organizationChat?.teammateId;
    const name = this.note().teammateName ?? this.store.teammates().find(t => t.id === teammateId)?.name ?? Resources.wakeTeammateName;
    return Resources.formatWaitingLine(name, this.isWaiting());
  });
  protected readonly time: Signal<string> = computed(() => Resources.formatNoteLineTime(formatDate(this.note().createdAt, Resources.noteLineTimeFormat, this.locale)));

  protected open(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat);
  }
}
