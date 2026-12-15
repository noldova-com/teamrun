/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal } from "@angular/core";

import { Resources } from "../../../resources";
import type { SentGroup } from "../../models/sent-group";
import { ChatStoreService } from "../../services/chat-store.service";

@Component({
  selector: "nol-teamrun-sent-group-line",
  templateUrl: "./sent-group-line.component.html",
  styleUrls: ["../fold-line.css", "../sent-message/sent-message.component.css"]
})
export class SentGroupLineComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);

  public readonly group: InputSignal<SentGroup> = input.required<SentGroup>();
  public readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  public readonly toggled: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly label: Signal<string> = computed(() => {
    const { messages } = this.group();
    return Resources.formatSentGroup(messages.length, messages.flatMap(t => t.recipientsIn(this.store.teammates())));
  });
}
