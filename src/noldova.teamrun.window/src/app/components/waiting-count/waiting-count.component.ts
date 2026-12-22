/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, input, type InputSignal, type Signal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../../resources";
import { WaitingEntry } from "../../models/waiting-entry";

@Component({
  selector: "button[nolTeamrunWaitingCount]",
  exportAs: "nolTeamrunWaitingCount",
  templateUrl: "./waiting-count.component.html",
  styleUrl: "./waiting-count.component.css",
  host: { "[attr.data-count]": "count()", "[attr.data-names]": "names()" }
})
export class WaitingCountComponent {
  public readonly waiting: InputSignal<readonly WaitingEntry[]> = input.required<readonly WaitingEntry[]>({ alias: "nolTeamrunWaitingCount" });

  private readonly senders: Signal<readonly string[]> = computed(() => WaitingEntry.sendersOf(this.waiting()));
  protected readonly count: Signal<string> = computed(() => Resources.formatTurnsWaiting(this.waiting().length));
  protected readonly names: Signal<string> = computed(() => !this.isNamed() || this.senders().length === 0 ? String.empty
    : `${Resources.groupedFrom}${Resources.formatNames(this.senders())}`);
  public readonly isNamed: Signal<boolean> = computed(() => this.senders().length <= Resources.waitingNamesShown);
  public readonly tooltip: Signal<string> = computed(() => this.senders().length === 0 ? String.empty : Resources.formatReplyFrom(Resources.formatNames(this.senders())));
}
