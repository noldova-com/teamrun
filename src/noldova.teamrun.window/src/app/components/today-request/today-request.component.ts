/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, Component, computed, effect, type ElementRef, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal, untracked,
  viewChild
} from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { ApprovalKind, type Teammate } from "@noldova/teamrun.protocol";
import { ButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { RequestOutOfSight } from "../../models/request-out-of-sight";
import { ConversationActions } from "../../services/conversation-actions";
import { AnswerableRow } from "../answerable-row";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { RequestCardComponent } from "../request-card/request-card.component";
import { TodayRowComponent } from "../today-row/today-row.component";

@Component({
  selector: "nol-teamrun-today-request",
  imports: [ButtonComponent, KeepsTabDirective, RequestCardComponent, TodayRowComponent, TooltipDirective],
  templateUrl: "./today-request.component.html",
  styleUrls: ["../today-words.css", "./today-request.component.css"],
  host: { "[attr.data-nol-teamrun-approval]": "request().id", "(keydown)": "ignoreHeldKey($event)" }
})
export class TodayRequestComponent extends AnswerableRow {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  protected readonly what: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("what");

  public readonly request: InputSignal<RequestOutOfSight> = input.required<RequestOutOfSight>();
  public readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  public readonly isPlaced: InputSignal<boolean> = input<boolean>(false);
  public readonly place: InputSignal<string> = input.required<string>();
  public readonly rows: InputSignal<HTMLElement> = input.required<HTMLElement>();
  public readonly now: InputSignal<number> = input.required<number>();
  public readonly isGone: InputSignal<boolean> = input<boolean>(false);
  public readonly toggled: OutputEmitterRef<void> = output<void>();

  protected readonly nameId: string = `${this.id}${Resources.waitingRowNameSuffix}`;
  protected readonly chatNameId: string = `${this.id}${Resources.todayChatSuffix}`;
  protected readonly contextIds: string = `${this.nameId} ${this.id} ${this.chatNameId}`;
  protected readonly teammate: Signal<Teammate | null> = computed(() => this.store.teammates().find(t => t.name === this.source().name) ?? null);
  protected readonly chatTitle: Signal<string> = computed(() => ConversationActions.titleOf(this.context, this.store, this.request().note.chatId));
  protected readonly verb: Signal<string | null> = computed(() =>
    this.row().approval.kind === ApprovalKind.Command && Object.isNull(this.row().hiddenKeys) ? Resources.todayRunLabel : this.label());

  protected readonly chatTooltip: Signal<string | null> = computed(() => ConversationActions.tooltipOf(this.context, this.store, this.request().note.chatId));
  protected readonly words: Signal<string> = computed(() => {
    const { approval, line, words } = this.row();
    const isFromSummary = !Object.isNull(line) || !approval.summary.endsWith(Resources.ellipsis);
    const isPrefixed = approval.nativeKind === Resources.approvalCodexCommandKind && isFromSummary && words.startsWith(Resources.runCommandPrefix);
    return isPrefixed ? words.slice(Resources.runCommandPrefix.length) : words;
  });

  public constructor() {
    super();
    effect(() => {
      this.isOpen();
      this.allows();
      untracked(() => this.keepFocus());
    });
  }

  protected show(): void {
    const { chatId, messageId } = this.request().note;
    ConversationActions.showReplyClicked(this.context, this.store, chatId, messageId);
  }

  protected keep(): Promise<void> {
    const { chatId, messageId } = this.request().note;
    return ConversationActions.showReplyAsync(this.context, this.store, chatId, messageId, false);
  }

  private keepFocus(): void {
    const { activeElement, body } = this.host.ownerDocument;
    if (!this.host.contains(activeElement))
      return;
    afterNextRender(() => {
      if (this.host.ownerDocument.activeElement === body && this.host.isConnected)
        this.host.querySelector<HTMLElement>(Resources.todayActionSelector)?.focus({ preventScroll: true });
    }, { injector: this.injector });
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
