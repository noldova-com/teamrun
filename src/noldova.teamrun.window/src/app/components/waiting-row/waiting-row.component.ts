/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component, computed, type ElementRef, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal, signal, viewChild, type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { Chat } from "@noldova/teamrun.protocol";
import { ButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { RequestOutOfSight } from "../../models/request-out-of-sight";
import { ConversationActions } from "../../services/conversation-actions";
import { TimeFormatService } from "../../services/time-format.service";
import { AnswerableRow } from "../answerable-row";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { RequestCardComponent } from "../request-card/request-card.component";

@Component({
  selector: "nol-teamrun-waiting-row",
  imports: [ButtonComponent, KeepsTabDirective, RequestCardComponent, TooltipDirective],
  templateUrl: "./waiting-row.component.html",
  styleUrls: ["./waiting-row.component.css"],
  host: { "[attr.data-nol-teamrun-approval]": "request().id", "(keydown)": "ignoreHeldKey($event)" }
})
export class WaitingRowComponent extends AnswerableRow {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly name: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("name");
  protected readonly what: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("what");

  public readonly request: InputSignal<RequestOutOfSight> = input.required<RequestOutOfSight>();
  public readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  public readonly place: InputSignal<string> = input.required<string>();
  public readonly rows: InputSignal<HTMLElement> = input.required<HTMLElement>();
  public readonly historyChatId: InputSignal<string> = input.required<string>();
  public readonly others: InputSignal<number> = input.required<number>();
  public readonly isListOpen: InputSignal<boolean> = input.required<boolean>();
  public readonly toggled: OutputEmitterRef<void> = output<void>();
  public readonly listToggled: OutputEmitterRef<void> = output<void>();

  private readonly isNameCut: WritableSignal<boolean> = signal(false);

  protected readonly nameId: string = `${this.id}${Resources.waitingRowNameSuffix}`;
  protected readonly contextIds: string = `${this.nameId} ${this.id}`;
  protected readonly chat: Signal<Chat | null> = computed(() => this.request().note.chatId === this.historyChatId() ? null : this.source().chat);
  private readonly time: Signal<string> = computed(() => this.times.timeOn(this.request().note.createdAt, this.clock.now()));
  protected readonly nameTip: Signal<string> = computed(() => this.isNameCut() ? Resources.formatNameAt(this.source().name, this.time()) : this.time());

  public constructor() {
    super();
  }

  protected open(chat: Chat): void {
    ConversationActions.openClicked(this.context, this.store, chat);
  }

  protected keep(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat, false);
  }

  protected override readOffer(): void {
    this.others();
  }

  protected override sizedParts(): readonly HTMLElement[] {
    return [this.name().nativeElement];
  }

  protected override measureParts(): void {
    const name = this.name().nativeElement;
    this.isNameCut.set(name.scrollWidth > name.clientWidth);
  }
}
