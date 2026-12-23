/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, inject, input, type InputSignal, output, type OutputEmitterRef } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { Chat } from "@noldova/teamrun.protocol";
import { OverlaySide, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { RequestEntry } from "../../models/request-entry";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { KeepsTabDirective } from "../keeps-tab.directive";

@Component({
  selector: "nol-teamrun-request-line",
  imports: [KeepsTabDirective, TooltipDirective],
  templateUrl: "./request-line.component.html",
  styleUrls: ["../answer-line.css", "./request-line.component.css"]
})
export class RequestLineComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);

  public readonly entry: InputSignal<RequestEntry> = input.required<RequestEntry>();
  public readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  public readonly toggled: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly below: OverlaySide = OverlaySide.below;

  protected open(chat: Chat): void {
    ConversationActions.openClicked(this.context, this.store, chat);
  }

  protected keep(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat, false);
  }
}
