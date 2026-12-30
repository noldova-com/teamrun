/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { ApprovalKind, type Teammate } from "@noldova/teamrun.protocol";
import { ButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ConversationActions } from "../../services/conversation-actions";
import { AnswerableRowDirective } from "../answerable-row.directive";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { RequestCardComponent } from "../request-card/request-card.component";
import { TodayRowComponent } from "../today-row/today-row.component";

@Component({
  selector: "nol-teamrun-today-request",
  imports: [ButtonComponent, KeepsTabDirective, RequestCardComponent, TodayRowComponent, TooltipDirective],
  templateUrl: "./today-request.component.html",
  styleUrls: ["../today-words.css", "./today-request.component.css"]
})
export class TodayRequestComponent extends AnswerableRowDirective {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);

  public readonly now: InputSignal<number> = input.required<number>();
  public readonly isGone: InputSignal<boolean> = input<boolean>(false);

  protected readonly nameId: string = `${this.id}${Resources.waitingRowNameSuffix}`;
  protected readonly contextIds: string = `${this.nameId} ${this.id}`;
  protected readonly teammate: Signal<Teammate | null> = computed(() => this.store.teammates().find(t => t.name === this.source().name) ?? null);
  protected readonly chatTitle: Signal<string> = computed(() => ConversationActions.titleOf(this.context, this.store, this.request().note.chatId));
  protected readonly verb: Signal<string | null> = computed(() =>
    this.row().approval.kind === ApprovalKind.Command && Object.isNull(this.row().hiddenKeys) ? Resources.todayRunLabel : this.label());

  public constructor() {
    super();
  }

  protected show(): void {
    const { chatId, messageId } = this.request().note;
    ConversationActions.showReplyClicked(this.context, this.store, chatId, messageId);
  }

  protected keep(): Promise<void> {
    const { chatId, messageId } = this.request().note;
    return ConversationActions.showReplyAsync(this.context, this.store, chatId, messageId, false);
  }

  protected override readOffer(): void {
    this.isGone();
  }

  protected override sizedParts(): readonly HTMLElement[] {
    return [];
  }

  protected override measureParts(): void {
    return;
  }
}
