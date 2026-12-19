/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { formatDate } from "@angular/common";
import { Component, computed, effect, inject, input, type InputSignal, LOCALE_ID, type Signal, untracked } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../../resources";
import { MessageControlState } from "../../models/message-control-state";
import type { SessionCompactedNote } from "../../models/session-compacted-note";
import { ChatStoreService } from "../../services/chat-store.service";

@Component({
  selector: "nol-teamrun-session-compacted-line",
  templateUrl: "./session-compacted-line.component.html",
  styleUrls: ["../column.css", "./session-compacted-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class SessionCompactedLineComponent {
  public readonly note: InputSignal<SessionCompactedNote> = input.required<SessionCompactedNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof Resources = Resources;
  private readonly locale: string = inject(LOCALE_ID);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly fallback: MessageControlState = new MessageControlState();
  protected readonly controls: Signal<MessageControlState> = computed(() => {
    const note = this.note();
    return this.store.messageControlsOf(note.chatId, note.messageId) ?? this.fallback;
  });
  protected readonly isOpen: Signal<boolean> = computed(() => this.controls().summaryOpen());
  protected readonly text: Signal<string> = computed(() => {
    const note = this.note();
    const time = formatDate(note.createdAt, Resources.noteLineTimeFormat, this.locale);
    if (Object.isNull(note.summary))
      return Resources.formatSessionCompactionFailedLine(note.text, time);
    const through = Object.isNull(note.throughAt) ? null : formatDate(note.throughAt, Resources.noteLineTimeFormat, this.locale);
    return Resources.formatSessionCompactedLine(note.teammateName, through, time, note.newSession);
  });

  public constructor() {
    effect(onCleanup => {
      const note = this.note();
      const controls = this.controls();
      controls.hasChanges;
      const remember = (): void => untracked(() => this.store.rememberMessageControls(note.messageId, controls, note.chatId));
      remember();
      onCleanup(() => {
        if (untracked(() => controls.hasChanges))
          remember();
      });
    });
  }

  protected toggle(event: Event): void {
    event.preventDefault();
    this.controls().summaryOpen.update(t => !t);
  }
}
