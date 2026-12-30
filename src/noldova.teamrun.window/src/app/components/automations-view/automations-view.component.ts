/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, type Signal, signal, untracked,
  type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type Automation, type AutomationOffer, type AutomationRun, type Chat, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, DialogService, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { AutomationGroup } from "../../models/automation-group";
import { AutomationRunDay } from "../../models/automation-run-day";
import { ConfirmRequest } from "../../models/confirm-request";
import { AutomationStoreService } from "../../services/automation-store.service";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { TimeFormatService } from "../../services/time-format.service";
import { AutomationDialogComponent } from "../automation-dialog/automation-dialog.component";
import { AutomationRowComponent } from "../automation-row/automation-row.component";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";

@Component({
  selector: "nol-teamrun-automations-view",
  imports: [AutomationRowComponent, ButtonComponent, NgTemplateOutlet, TooltipDirective],
  providers: [ChatStoreService.provider, AutomationStoreService],
  templateUrl: "./automations-view.component.html",
  styleUrls: ["../settings-view.css", "../failure-row.css", "./automations-view.component.css"]
})
export class AutomationsViewComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly variants: typeof ButtonVariant = ButtonVariant;
  protected readonly signedOutNote: string = ProtocolResources.automationGitHubSignedOut;
  protected readonly reasonSelector: string = ".run-reason";
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly automations: AutomationStoreService = inject(AutomationStoreService);
  protected readonly error: WritableSignal<string | null> = signal(null);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly dialogs: DialogService = inject(DialogService);
  protected readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector: Injector = inject(Injector);
  private readonly room: WritableSignal<number> = signal(Resources.automationNextRoom);
  protected readonly showsNext: Signal<boolean> = computed(() => this.room() >= Resources.automationNextRoom);
  protected readonly showsLast: Signal<boolean> = computed(() => this.room() >= Resources.automationLastRoom);
  protected readonly now: WritableSignal<number> = signal(this.clock.now());
  protected readonly isHeld: Signal<boolean> = computed(() => this.automations.shown()?.isHeld === true || this.automations.shown()?.areAgentsStopped === true);
  protected readonly groups: Signal<readonly AutomationGroup[]> = computed(() => {
    const shown = this.automations.shown()?.automations ?? [];
    const watching = shown.filter(t => !Object.isNull(t.rule.watch));
    return [new AutomationGroup(Resources.automationTimeGroupLabel, shown.filter(t => Object.isNull(t.rule.watch)), false),
      new AutomationGroup(Resources.automationOnGitHubLabel, watching, watching.some(t => t.isOn && t.note === ProtocolResources.automationGitHubSignedOut))]
      .filter(t => t.automations.length > 0);
  });
  private readonly runs: Signal<readonly AutomationRun[]> = computed(() => this.automations.shown()?.runs ?? []);
  protected readonly days: Signal<readonly AutomationRunDay[]> = computed(() => {
    const dayOf = (run: AutomationRun): string => this.times.day(run.startedAt ?? run.dueAt, this.now());
    return [...new Set(this.runs().map(dayOf))].map(label => new AutomationRunDay(label, this.runs().filter(t => dayOf(t) === label)));
  });

  public constructor() {
    effect(() => {
      this.automations.shown();
      untracked(() => this.keepFocus());
    });
    const sizes = new ResizeObserver(() => this.measure());
    afterNextRender(() => {
      this.measure();
      sizes.observe(this.host);
    });
    const destroyed = inject(DestroyRef);
    destroyed.onDestroy(() => sizes.disconnect());
    destroyed.onDestroy(this.clock.every(Resources.automationClockInterval, () => this.now.set(this.clock.now())));
  }

  protected chatsOf({ id, rule }: Automation): readonly Chat[] {
    const ids = new Set([rule.chatId, ...this.runs().filter(t => t.automationId === id).map(t => t.chatId)]);
    return [null, ...this.store.projects().map(t => t.id)].flatMap(t => this.store.conversationsOf(t)).filter(t => ids.has(t.id));
  }

  protected wordsOf(run: AutomationRun): string {
    return Resources.formatAutomationRun(run, this.now());
  }

  protected dotOf(run: AutomationRun): string {
    return Resources.automationRunDots[run.state];
  }

  protected edit(automation: Automation | null): void {
    const dialog = this.dialogs.open(AutomationDialogComponent, ".nol-teamrun-automation-text");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("automations", this.automations);
    dialog.componentRef?.setInput("automation", automation);
    dialog.componentInstance?.closed.subscribe(() => {
      dialog.close();
      if (!Object.isNull(automation))
        this.returnFocus(automation);
    });
  }

  protected remove(automation: Automation): void {
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.deleteAutomationLabel, Resources.formatDeleteAutomation(automation.rule.name),
      Resources.deleteAutomationLabel, null, true));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        void this.reportAsync(this.automations.removeAsync(automation));
    });
  }

  protected turn(automation: Automation, isOn: boolean): void {
    void this.reportAsync(this.automations.switchAsync(automation, isOn));
  }

  protected agree(automation: Automation, offer: AutomationOffer): void {
    void this.reportAsync(this.automations.agreeAsync(automation, offer));
  }

  protected run(automation: Automation): void {
    void this.reportAsync(this.automations.runNowAsync(automation));
  }

  protected stop(automation: Automation): void {
    void this.reportAsync(this.automations.stopAsync(automation));
  }

  protected hold(isHeld: boolean): void {
    void this.reportAsync(this.automations.holdAsync(isHeld));
  }

  protected openChat(chatId: string): void {
    void this.context.runCommandAsync(Resources.openChatCommand, { [Resources.chatIdArgument]: chatId });
  }

  protected signIn(): void {
    void this.store.openSettings(Resources.gitAccountsSettingsPage);
  }

  private keepFocus(): void {
    const focused = this.host.querySelector<HTMLElement>(":focus");
    if (Object.isNull(focused))
      return;
    const index = this.rows().findIndex(t => t.contains(focused));
    afterNextRender(() => {
      if (focused.isConnected)
        return;
      const rows = this.rows();
      const next = rows[Math.min(index, rows.length - 1)] ?? this.host;
      next.querySelector<HTMLElement>(".nol-teamrun-row-menu, .nol-teamrun-add")?.focus();
    }, { injector: this.injector });
  }

  private returnFocus({ id }: Automation): void {
    afterNextRender(() => {
      const { activeElement, body } = this.host.ownerDocument;
      if (activeElement === body)
        this.rows().find(t => t.getAttribute(Resources.automationAttribute) === id)?.querySelector<HTMLElement>(".nol-teamrun-row-menu")?.focus();
    }, { injector: this.injector });
  }

  private rows(): readonly HTMLElement[] {
    return [...this.host.querySelectorAll<HTMLElement>(`[${Resources.automationAttribute}]`)];
  }

  private measure(): void {
    if (this.host.clientWidth > 0)
      this.room.set(this.host.clientWidth / Number.parseFloat(getComputedStyle(this.host.ownerDocument.documentElement).fontSize));
  }

  private async reportAsync(change: Promise<string | null>): Promise<void> {
    this.error.set(await change);
  }
}
