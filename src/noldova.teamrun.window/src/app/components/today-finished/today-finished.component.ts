/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, Component, computed, ElementRef, inject, Injector, input, type InputSignal, output, type OutputEmitterRef, type Signal, signal,
  type WritableSignal
} from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { ButtonComponent, ButtonVariant, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { FinishedRow } from "../../models/finished-row";
import type { HeldRow } from "../../models/held-row";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { TodayRowComponent } from "../today-row/today-row.component";

@Component({
  selector: "nol-teamrun-today-finished",
  imports: [ButtonComponent, KeepsTabDirective, TodayRowComponent, TooltipDirective],
  templateUrl: "./today-finished.component.html",
  styleUrls: ["../today-words.css", "../today-list.css", "./today-finished.component.css"]
})
export class TodayFinishedComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly injector: Injector = inject(Injector);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly isWhole: WritableSignal<boolean> = signal(false);

  public readonly rows: InputSignal<readonly HeldRow<FinishedRow>[]> = input.required<readonly HeldRow<FinishedRow>[]>();
  public readonly count: InputSignal<number> = input.required<number>();
  public readonly now: InputSignal<number> = input.required<number>();
  public readonly cleared: OutputEmitterRef<void> = output<void>();

  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly headingId: string = Resources.todayFinishedHeadingId;
  protected readonly shown: Signal<readonly HeldRow<FinishedRow>[]> = computed(() =>
    this.isWhole() ? this.rows() : this.rows().slice(0, Resources.todayFinishedShown));

  protected chatOf(row: FinishedRow): string {
    return row.chatCount === 1 ? ConversationActions.titleOf(this.context, this.store, row.newest.chatId) : Resources.formatChatCount(row.chatCount);
  }

  protected tooltipOf(row: FinishedRow): string | null {
    return row.chatCount === 1 ? ConversationActions.tooltipOf(this.context, this.store, row.newest.chatId) : null;
  }

  protected showReply(row: FinishedRow): void {
    ConversationActions.showReplyClicked(this.context, this.store, row.newest.chatId, row.newest.replyId);
  }

  protected keepReply(row: FinishedRow): Promise<void> {
    return ConversationActions.showReplyAsync(this.context, this.store, row.newest.chatId, row.newest.replyId, false);
  }

  protected showAll(): void {
    const next = this.shown().length;
    this.isWhole.set(true);
    afterNextRender(() => this.host.querySelectorAll<HTMLElement>(Resources.todayOpenSelector).item(next).focus(), { injector: this.injector });
  }
}
