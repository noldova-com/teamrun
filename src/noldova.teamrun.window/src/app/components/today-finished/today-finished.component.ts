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
import type { Work } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, IconButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { FinishedRow } from "../../models/finished-row";
import type { HeldRow } from "../../models/held-row";
import { TeammateChat } from "../../models/teammate-chat";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { TaskGroupHeaderComponent } from "../task-group-header/task-group-header.component";
import { TodayRowComponent } from "../today-row/today-row.component";

@Component({
  selector: "nol-teamrun-today-finished",
  imports: [ButtonComponent, IconButtonComponent, KeepsTabDirective, TaskGroupHeaderComponent, TodayRowComponent, TooltipDirective],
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
  public readonly failed: InputSignal<number> = input.required<number>();
  public readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  public readonly now: InputSignal<number> = input.required<number>();
  public readonly toggled: OutputEmitterRef<HTMLElement> = output<HTMLElement>();
  public readonly cleared: OutputEmitterRef<void> = output<void>();

  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly headingId: string = Resources.todayFinishedHeadingId;
  protected readonly listId: string = Resources.todayFinishedListId;
  protected readonly failure: Signal<string | null> = computed(() => this.failed() === 0 ? null : Resources.formatTodayFailed(this.failed()));
  protected readonly shown: Signal<readonly HeldRow<FinishedRow>[]> = computed(() =>
    !this.isOpen() ? [] : this.isWhole() ? this.rows() : this.rows().slice(0, Resources.todayFinishedShown));
  protected readonly placed: Signal<ReadonlySet<string | null>> = computed(() =>
    TeammateChat.inSeveral(this.shown().map(t => new TeammateChat(t.row.work.teammateId, t.row.work.chatId))));

  protected chatOf(work: Work): string {
    return ConversationActions.titleOf(this.context, this.store, work.chatId);
  }

  protected tooltipOf(work: Work): string | null {
    return ConversationActions.tooltipOf(this.context, this.store, work.chatId);
  }

  protected showReply(work: Work): void {
    ConversationActions.showReplyClicked(this.context, this.store, work.chatId, work.replyId);
  }

  protected keepReply(work: Work): Promise<void> {
    return ConversationActions.showReplyAsync(this.context, this.store, work.chatId, work.replyId, false);
  }

  protected showAll(): void {
    const next = this.shown().length;
    this.isWhole.set(true);
    afterNextRender(() => this.host.querySelectorAll<HTMLElement>(Resources.todayOpenSelector).item(next).focus(), { injector: this.injector });
  }
}
