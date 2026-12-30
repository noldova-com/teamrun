/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, ElementRef, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal, signal, viewChild,
  type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type Automation, type AutomationOffer, type AutomationRun, type Chat, Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";
import { AvatarSize, ContextMenuTriggerDirective, IconButtonComponent, MenuComponent, MenuItemComponent, MenuSeparatorComponent, MenuTriggerDirective, OverlayAlignment,
  SwitchComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatStoreService } from "../../services/chat-store.service";
import { TimeFormatService } from "../../services/time-format.service";
import { ContextMenuStateDirective } from "../pages/pages-view/context-menu-state.directive";
import { TeammateAvatarComponent } from "../teammate-avatar/teammate-avatar.component";

@Component({
  selector: "[nol-teamrun-automation-row]",
  imports: [ContextMenuStateDirective, ContextMenuTriggerDirective, IconButtonComponent, MenuComponent, MenuItemComponent, MenuSeparatorComponent, MenuTriggerDirective,
    SwitchComponent, TeammateAvatarComponent, TooltipDirective],
  templateUrl: "./automation-row.component.html",
  styleUrls: ["../settings-view.css", "./automation-row.component.css"],
  host: {
    "[class.is-off]": "!automation().isOn",
    "[attr.data-automation]": "automation().id",
    "(contextmenu)": "contextMenu().openAtPointer($event, more().nativeElement)",
    "(keydown)": "contextMenu().openFromKeyboard($event, more().nativeElement)"
  }
})
export class AutomationRowComponent {
  public readonly store: InputSignal<ChatStoreService> = input.required<ChatStoreService>();
  public readonly automation: InputSignal<Automation> = input.required<Automation>();
  public readonly last: InputSignal<AutomationRun | null> = input.required<AutomationRun | null>();
  public readonly chats: InputSignal<readonly Chat[]> = input.required<readonly Chat[]>();
  public readonly now: InputSignal<number> = input.required<number>();
  public readonly isBusy: InputSignal<boolean> = input.required<boolean>();
  public readonly isHeld: InputSignal<boolean> = input.required<boolean>();
  public readonly showsNext: InputSignal<boolean> = input.required<boolean>();
  public readonly showsLast: InputSignal<boolean> = input.required<boolean>();
  public readonly ran: OutputEmitterRef<void> = output<void>();
  public readonly stopped: OutputEmitterRef<void> = output<void>();
  public readonly edited: OutputEmitterRef<void> = output<void>();
  public readonly removed: OutputEmitterRef<void> = output<void>();
  public readonly agreed: OutputEmitterRef<AutomationOffer> = output<AutomationOffer>();
  public readonly turned: OutputEmitterRef<boolean> = output<boolean>();
  public readonly chatOpened: OutputEmitterRef<string> = output<string>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly small: AvatarSize = AvatarSize.Small;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly isMenuOpen: WritableSignal<boolean> = signal(false);
  protected readonly contextMenu: Signal<ContextMenuTriggerDirective> = viewChild.required(ContextMenuTriggerDirective);
  protected readonly more: Signal<ElementRef<HTMLElement>> = viewChild.required<string, ElementRef<HTMLElement>>("more", { read: ElementRef });
  private readonly times: TimeFormatService = inject(TimeFormatService);

  protected readonly isOpen: Signal<boolean> = computed(() => this.last()?.isOpen === true);
  protected readonly isRunDisabled: Signal<boolean> = computed(() => !this.isOpen() && (this.isBusy() || this.isHeld() || !Object.isNull(this.automation().offer)));
  protected readonly runLabel: Signal<string> = computed(() => this.isOpen() ? Resources.stopAutomationLabel : Resources.runAutomationLabel);
  protected readonly teammate: Signal<Teammate | null> = computed(() => this.store().teammates().find(t => t.id === this.automation().rule.teammateId) ?? null);
  protected readonly told: Signal<AutomationRun | null> = computed(() => {
    const last = this.last();
    return this.showsLast() || Object.isNull(last) || !Resources.automationToldStates.includes(last.state) ? null : last;
  });
  protected readonly details: Signal<string> = computed(() => {
    const told = this.told();
    return Resources.formatAutomationDetails([Object.isNull(told) ? null : this.lastWordsOf(told),
      this.teammate()?.name ?? Resources.unavailableTeammateLabel, this.starts(), this.automation().isOn || this.showsNext() ? null : Resources.automationOffLabel]);
  });
  protected readonly note: Signal<string | null> = computed(() => {
    const { note } = this.automation();
    return note === ProtocolResources.automationGitHubSignedOut ? null : note;
  });
  private readonly nextAt: Signal<string | null> = computed(() => this.automation().isOn && !this.isHeld() ? this.automation().nextAt : null);
  protected readonly next: Signal<string> = computed(() => {
    const nextAt = this.nextAt();
    if (!this.automation().isOn)
      return Resources.automationOffLabel;
    return Object.isNull(nextAt) ? String.empty : Resources.formatAutomationNextTime(this.times.next(nextAt, this.now()));
  });
  protected readonly nextFull: Signal<string | null> = computed(() => {
    const nextAt = this.nextAt();
    return Object.isNull(nextAt) ? null : Resources.formatAutomationNextTime(this.times.dayAndTime(nextAt, this.now()));
  });
  protected readonly nameHint: Signal<string> = computed(() => Resources.formatAutomationDetails([this.automation().rule.name, this.showsNext() ? null : this.nextFull()]));

  protected lastWordsOf(last: AutomationRun): string {
    return Resources.formatAutomationLast(last, this.times.past(last.startedAt ?? last.dueAt, this.now()), this.now());
  }

  protected runOrStop(): void {
    if (this.isOpen())
      this.stopped.emit();
    else if (!this.isRunDisabled())
      this.ran.emit();
  }

  private starts(): string {
    const { time, watch } = this.automation().rule;
    let words = String.empty;
    if (!Object.isNull(time))
      words = Resources.formatAutomationTime(time, t => this.times.time(t), t => this.times.shortDateTime(t));
    if (!Object.isNull(watch))
      words = Resources.formatAutomationWatch(watch.event, watch.isOnlyMine, watch.repository);
    return words;
  }
}
