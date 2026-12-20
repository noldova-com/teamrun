/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, type InputSignal, input, type Signal } from "@angular/core";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { OverlaySide, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { TeammateStatus } from "../../enums/teammate-status";
import { ChatStoreService } from "../../services/chat-store.service";
import { PersonFlagStoreService } from "../../services/person-flag-store.service";
import { TeammateStatusStoreService } from "../../services/teammate-status-store.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";

@Component({
  selector: "nol-teamrun-teammate-status",
  imports: [TooltipDirective],
  providers: [ChatStoreService.provider, TeammateStatusStoreService.provider],
  host: { "class": "nol-teamrun-teammate-status", "[class.for-you]": "tone() === 'for-you'", "[class.waiting]": "tone() === 'waiting'", "[class.stopped]": "tone() === 'stopped'" },
  templateUrl: "./teammate-status.component.html",
  styleUrls: ["../running-dot.css", "./teammate-status.component.css"]
})
export class TeammateStatusComponent {
  private readonly statuses: TeammateStatusStoreService = inject(TeammateStatusStoreService);
  private readonly chats: ChatStoreService = inject(ChatStoreService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly flags: PersonFlagStoreService = PersonFlagStoreService.of(inject(WindowPartTokens.context));

  public readonly teammateId: InputSignal<string> = input<string>(String.empty);
  public readonly status: InputSignal<TeammateStatus | null> = input<TeammateStatus | null>(null);
  public readonly labelled: InputSignal<boolean> = input<boolean>(true);
  public readonly chatId: InputSignal<string | null> = input<string | null>(null);

  protected readonly shown: Signal<TeammateStatus> = computed(() => this.status() ?? this.statuses.statusOf(this.teammateId())());
  protected readonly label: Signal<string> = computed(() => {
    const teammate = this.shown() === TeammateStatus.UsageLimit && Object.isNull(this.status()) ? this.chats.teammate(this.teammateId()) : null;
    const until = Object.isNull(teammate) ? null : this.usage.usedUpTimeOf(this.chats.planUsageOfProvider(teammate.providerId, teammate.model));
    return Object.isNull(until) ? Resources.teammateStatusLabels[this.shown()] : Resources.formatUsageLimitUntil(until);
  });
  protected readonly note: Signal<string | null> = computed(() => {
    if (this.shown() === TeammateStatus.ForYou) {
      const chatId = this.chatId();
      const flags = Object.isNull(chatId) ? this.flags.ofTeammate(this.teammateId()) : this.flags.ofChat(chatId);
      return flags.length === 0 ? null : flags.map(t => t.line).join(Resources.titleSeparator);
    }
    return Object.isNull(this.status()) ? this.statuses.stopTextOf(this.teammateId()) : null;
  });
  protected readonly explains: Signal<boolean> = computed(() => !Object.isNull(this.note()) || (!this.labelled() && this.shown() === TeammateStatus.UsageLimit));
  protected readonly works: Signal<boolean> = computed(() => {
    const chatId = this.chatId();
    return this.shown() === TeammateStatus.ForYou && (Object.isNull(chatId) ? this.statuses.isWorking(this.teammateId()) : this.chats.isWorking(chatId));
  });
  protected readonly pulses: Signal<boolean> = computed(() => this.works() || this.shown() === TeammateStatus.Working);
  protected readonly spoken: Signal<string> = computed(() => this.shown() === TeammateStatus.ForYou
    ? Resources.formatFlagStatus(this.label(), this.works(), this.note()) : this.label());
  protected readonly image: string = Resources.imageRole;
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly beside: OverlaySide = OverlaySide.end;
  protected readonly row: string = ".nol-teamrun-row";
  protected readonly tone: Signal<string> = computed(() => Resources.teammateStatusTones[this.shown()]);
  protected readonly dot: Signal<string> = computed(() => `dot ${this.tone()}`);
}
