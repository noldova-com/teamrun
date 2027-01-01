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
import { type Automation, type AutomationOffer, type AutomationRun, AutomationRunState, type Chat, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, DialogService, SectionHeaderComponent, SectionHeaderDetailDirective, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { AutomationSection } from "../../enums/automation-section";
import { AutomationGroup } from "../../models/automation-group";
import { AutomationRunDay } from "../../models/automation-run-day";
import { ConfirmRequest } from "../../models/confirm-request";
import { AutomationFoldsService } from "../../services/automation-folds.service";
import { AutomationStoreService } from "../../services/automation-store.service";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { TimeFormatService } from "../../services/time-format.service";
import { AutomationDialogComponent } from "../automation-dialog/automation-dialog.component";
import { AutomationRowComponent } from "../automation-row/automation-row.component";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";

@Component({
  selector: "nol-teamrun-automations-view",
  imports: [AutomationRowComponent, ButtonComponent, NgTemplateOutlet, SectionHeaderComponent, SectionHeaderDetailDirective, TooltipDirective],
  providers: [ChatStoreService.provider, AutomationStoreService],
  templateUrl: "./automations-view.component.html",
  styleUrls: ["../settings-view.css", "../failure-row.css", "./automations-view.component.css"]
})
export class AutomationsViewComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly variants: typeof ButtonVariant = ButtonVariant;
  protected readonly sections: typeof AutomationSection = AutomationSection;
  protected readonly signedOutNote: string = ProtocolResources.automationGitHubSignedOut;
  protected readonly reasonSelector: string = ".run-reason";
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly automations: AutomationStoreService = inject(AutomationStoreService);
  protected readonly folds: AutomationFoldsService = inject(AutomationFoldsService);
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
    return [new AutomationGroup(AutomationSection.Timed, Resources.automationTimeGroupLabel, shown.filter(t => Object.isNull(t.rule.watch)), false),
      new AutomationGroup(AutomationSection.GitHub, Resources.automationOnGitHubLabel, watching,
        watching.some(t => t.isOn && t.note === ProtocolResources.automationGitHubSignedOut))]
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
    effect(() => {
      const wantedId = this.store.wantedAutomationId();
      const group = this.groups().find(t => t.automations.some(u => u.id === wantedId));
      if (!Object.isNull(wantedId) && !Object.isUndefined(group))
        untracked(() => this.reveal(group.section, wantedId));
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

  protected troubleOf(group: AutomationGroup): AutomationRunState | null {
    if (group.isSignedOut)
      return AutomationRunState.WaitsForPerson;
    return this.worstOf(group.automations) ?? (group.automations.some(t => !t.isOn && !Object.isNull(t.note)) ? AutomationRunState.Failed : null);
  }

  protected runsTrouble(): AutomationRunState | null {
    return this.worstOf(this.groups().flatMap(t => t.automations));
  }

  protected troubleDot(trouble: AutomationRunState): string {
    return Resources.automationRunDots[trouble];
  }

  protected troubleWords(trouble: AutomationRunState): string {
    return trouble === AutomationRunState.Failed ? Resources.automationFailedInside : Resources.automationWaitsInside;
  }

  protected wordsOf(run: AutomationRun): string {
    return Resources.formatAutomationRun(run, this.now());
  }

  protected dotOf(run: AutomationRun): string {
    return Resources.automationRunDots[run.state];
  }

  protected edit(automation: Automation | null): void {
    const known = new Set(this.automations.shown()?.automations.map(t => t.id));
    const dialog = this.dialogs.open(AutomationDialogComponent, ".nol-teamrun-automation-text");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("automations", this.automations);
    dialog.componentRef?.setInput("automation", automation);
    dialog.componentInstance?.closed.subscribe(() => {
      dialog.close();
      if (Object.isNull(automation))
        this.store.wantedAutomationId.set(this.automations.shown()?.automations.find(t => !known.has(t.id))?.id ?? null);
      else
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
    void this.holdAsync(isHeld);
  }

  protected openChat(chatId: string): void {
    void this.context.runCommandAsync(Resources.openChatCommand, { [Resources.chatIdArgument]: chatId });
  }

  protected signIn(): void {
    void this.store.openSettings(Resources.gitAccountsSettingsPage);
  }

  private worstOf(automations: readonly Automation[]): AutomationRunState | null {
    const states = automations.map(t => this.automations.lastRunOf(t)?.state);
    return [AutomationRunState.WaitsForPerson, AutomationRunState.Failed].find(t => states.includes(t)) ?? null;
  }

  private reveal(section: AutomationSection, id: string): void {
    this.store.wantedAutomationId.set(null);
    if (!this.folds.isOpen(section))
      this.folds.toggle(section);
    afterNextRender(() => this.rowOf(id)?.scrollIntoView({ block: "nearest" }), { injector: this.injector });
  }

  private rowOf(id: string): HTMLElement | undefined {
    return this.rows().find(t => t.getAttribute(Resources.automationAttribute) === id);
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
        this.rowOf(id)?.querySelector<HTMLElement>(".nol-teamrun-row-menu")?.focus();
    }, { injector: this.injector });
  }

  private rows(): readonly HTMLElement[] {
    return [...this.host.querySelectorAll<HTMLElement>(`[${Resources.automationAttribute}]`)];
  }

  private measure(): void {
    if (this.host.clientWidth > 0)
      this.room.set(this.host.clientWidth / Number.parseFloat(getComputedStyle(this.host.ownerDocument.documentElement).fontSize));
  }

  private async holdAsync(isHeld: boolean): Promise<void> {
    const failure = await this.automations.holdAsync(isHeld);
    this.error.set(isHeld && this.automations.shown()?.isHoldUnsaved === true ? null : failure);
  }

  private async reportAsync(change: Promise<string | null>): Promise<void> {
    this.error.set(await change);
  }
}
