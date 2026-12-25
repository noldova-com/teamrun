/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, effect, inject, input, type InputSignal, type Signal, untracked } from "@angular/core";
import "@noldova/context.core";
import { type LinkOpenEvent, MarkdownLinkSchemes } from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { ChatLinks } from "../../models/chat-links";
import { CopiedPart } from "../../models/copied-part";
import { MessageControlState } from "../../models/message-control-state";
import type { SessionCompactedNote } from "../../models/session-compacted-note";
import { ChatStoreService } from "../../services/chat-store.service";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-session-compacted-line",
  imports: [MarkdownViewComponent],
  providers: [ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./session-compacted-line.component.html",
  styleUrls: ["../column.css", "../thought-text.css", "./session-compacted-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class SessionCompactedLineComponent implements ICopiedLine {
  public readonly note: InputSignal<SessionCompactedNote> = input.required<SessionCompactedNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly fallback: MessageControlState = new MessageControlState();
  protected readonly controls: Signal<MessageControlState> = computed(() => {
    const note = this.note();
    return this.store.messageControlsOf(note.chatId, note.messageId) ?? this.fallback;
  });
  protected readonly isOpen: Signal<boolean> = computed(() => this.controls().summaryOpen());
  protected readonly text: Signal<string> = computed(() => {
    const note = this.note();
    const time = this.times.time(note.createdAt);
    if (Object.isNull(note.summary))
      return Resources.formatSessionCompactionFailedLine(note.text, time);
    const through = Object.isNull(note.throughAt) ? null : this.times.timeOn(note.throughAt, note.createdAt);
    return Resources.formatSessionCompactedLine(note.teammateName, through, time, note.newSession);
  });
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => {
    const { summary } = this.note();
    return [CopiedPart.block(this.text()), ...Object.isNull(summary) ? [] : [CopiedPart.block(Resources.sessionCompactedSummaryLabel),
      ...this.isOpen() ? [CopiedPart.markdown(this.linked(summary))] : []]];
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

  protected linked(text: string): string {
    return ChatLinks.linkedWhole(text, t => this.store.conversation(t)?.title ?? null);
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.store.folderOf(this.note().chatId));
  }

  protected toggle(event: Event): void {
    event.preventDefault();
    this.controls().summaryOpen.update(t => !t);
  }
}
