/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { ChangeDetectorRef, Component, DestroyRef, type InputSignal, type OutputEmitterRef, type Signal, type WritableSignal, computed, effect, inject, input,
  output, signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type ChatScratchSize, ScratchRules } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, CheckboxComponent, DialogService, FieldMessageComponent, SwitchComponent,
  TextFieldComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ConfirmRequest } from "../../models/confirm-request";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ScratchFolders } from "../../services/scratch-folders";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";

@Component({
  selector: "nol-teamrun-scratch-rules",
  imports: [ButtonComponent, CheckboxComponent, FieldMessageComponent, SwitchComponent, TextFieldComponent],
  templateUrl: "./scratch-rules.component.html",
  styleUrl: "./scratch-rules.component.css"
})
export class ScratchRulesComponent {
  public readonly isReady: InputSignal<boolean> = input.required<boolean>();
  public readonly cleaned: OutputEmitterRef<void> = output();

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly rules: WritableSignal<ScratchRules | null> = signal(null);
  protected readonly isCleaning: WritableSignal<boolean> = signal(false);
  private readonly saved: WritableSignal<ScratchRules | null> = signal(null);
  private readonly cleanings: WritableSignal<number> = signal(0);
  private readonly plan: WritableSignal<readonly ChatScratchSize[] | null> = signal(null);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly changes: ChangeDetectorRef = inject(ChangeDetectorRef);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly folders: ScratchFolders = new ScratchFolders(this.context);
  private readonly leaving: AbortController = new AbortController();
  private planning: AbortController = new AbortController();
  private saving: Promise<void> = Promise.resolve();

  private readonly planned: Signal<readonly ChatScratchSize[]> = computed(() => this.plan() ?? []);
  protected readonly hasPlan: Signal<boolean> = computed(() => this.planned().length > 0);
  protected readonly planText: Signal<string> = computed(() => {
    const rules = this.rules();
    if (Object.isNull(rules) || !rules.cleansUnused && !rules.limitsTotal)
      return Resources.scratchNoRuleText;
    const plan = this.plan();
    if (Object.isNull(plan))
      return Resources.scratchPlanningText;
    return plan.length === 0 ? Resources.scratchNothingPlannedText : Resources.formatScratchPlan(plan.length, Resources.formatFileSize(ScratchRulesComponent.sizeOf(plan)));
  });

  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.leaving.abort();
      this.planning.abort();
    });
    effect(() => {
      this.cleanings();
      if (this.isReady() && !Object.isNull(this.saved()))
        void this.planAsync();
    });
    void this.readAsync();
  }

  protected chooseUnused(rules: ScratchRules, isChosen: boolean): void {
    this.save(new ScratchRules(isChosen, rules.unusedDays, rules.limitsTotal, rules.totalGigabytes, rules.isAutomatic));
  }

  protected chooseLimit(rules: ScratchRules, isChosen: boolean): void {
    this.save(new ScratchRules(rules.cleansUnused, rules.unusedDays, isChosen, rules.totalGigabytes, rules.isAutomatic));
  }

  protected chooseAutomatic(rules: ScratchRules, isChosen: boolean): void {
    this.save(new ScratchRules(rules.cleansUnused, rules.unusedDays, rules.limitsTotal, rules.totalGigabytes, isChosen));
  }

  protected setDays(rules: ScratchRules, event: Event): void {
    const days = ScratchRulesComponent.numberOf(event, rules.unusedDays, Resources.scratchUnusedLimit);
    this.save(new ScratchRules(rules.cleansUnused, days, rules.limitsTotal, rules.totalGigabytes, rules.isAutomatic));
  }

  protected setGigabytes(rules: ScratchRules, event: Event): void {
    const gigabytes = ScratchRulesComponent.numberOf(event, rules.totalGigabytes, Resources.scratchLimitLimit);
    this.save(new ScratchRules(rules.cleansUnused, rules.unusedDays, rules.limitsTotal, gigabytes, rules.isAutomatic));
  }

  protected ask(): void {
    const plan = this.planned();
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-confirm");
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.formatScratchPlanTitle(plan.length),
      Resources.formatScratchPlanQuestion(plan.length, Resources.formatFileSize(ScratchRulesComponent.sizeOf(plan))), Resources.scratchMoveConfirmLabel));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        void this.cleanAsync(plan.map(t => t.chatId));
    });
  }

  private save(rules: ScratchRules): void {
    this.rules.set(rules);
    this.changes.detectChanges();
    this.plan.set(null);
    this.planning.abort();
    this.saving = this.saving.then(() => this.saveAsync(rules));
  }

  private async saveAsync(rules: ScratchRules): Promise<void> {
    this.error.set(null);
    try {
      this.saved.set(await this.folders.saveRulesAsync(rules));
    }
    catch (error) {
      this.error.set(OrganizationStoreService.messageOf(error));
      await this.readAsync();
    }
  }

  private async readAsync(): Promise<void> {
    try {
      const rules = await this.folders.readRulesAsync(this.leaving.signal);
      this.rules.set(rules);
      this.saved.set(rules);
    }
    catch (error) {
      this.fail(error, this.leaving.signal);
    }
  }

  private async planAsync(): Promise<void> {
    this.planning.abort();
    const planning = new AbortController();
    this.planning = planning;
    this.plan.set(null);
    try {
      const plan = await this.folders.planRulesAsync(planning.signal);
      planning.signal.throwIfAborted();
      this.plan.set(plan);
    }
    catch (error) {
      this.fail(error, planning.signal);
    }
  }

  private async cleanAsync(chatIds: readonly string[]): Promise<void> {
    this.isCleaning.set(true);
    this.error.set(null);
    try {
      const result = await this.folders.runRulesAsync(chatIds);
      if (result.cleaned < chatIds.length)
        this.error.set(Resources.formatScratchPlanKept(result.cleaned, chatIds.length));
      else
        this.announcer.announce(Resources.formatScratchPlanDone(result.cleaned, Resources.formatFileSize(result.size)), AnnouncementPoliteness.Polite);
    }
    catch (error) {
      this.error.set(OrganizationStoreService.messageOf(error));
    }
    this.isCleaning.set(false);
    if (this.leaving.signal.aborted)
      return;
    this.plan.set(null);
    this.cleanings.update(t => t + 1);
    this.cleaned.emit();
  }

  private fail(error: unknown, signal: AbortSignal): void {
    if (!signal.aborted)
      this.error.set(OrganizationStoreService.messageOf(error));
  }

  private static sizeOf(plan: readonly ChatScratchSize[]): number {
    return plan.reduce((sum, t) => sum + (t.size ?? 0), 0);
  }

  private static numberOf(event: Event, usual: number, limit: number): number {
    if (!(event.target instanceof HTMLInputElement))
      return usual;
    const value = event.target.valueAsNumber;
    const taken = Number.isInteger(value) && value >= 1 && value <= limit ? value : usual;
    event.target.value = String(taken);
    return taken;
  }
}
