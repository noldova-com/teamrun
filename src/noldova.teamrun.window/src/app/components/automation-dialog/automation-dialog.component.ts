/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, type InputSignal, linkedSignal, output,
  type OutputEmitterRef, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type Automation, AutomationEventKind, AutomationRepeat, AutomationRule, AutomationTime, AutomationWatch, type Provider,
  Resources as ProtocolResources, type Teammate, type TeammateChatSettings } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, CheckboxComponent, DialogComponent, DialogSize, FieldMessageComponent, FieldMessageKind, RadioComponent,
  RadioGroupComponent, SelectComponent, SelectOption, TextFieldComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { AutomationField } from "../../enums/automation-field";
import { AutomationStart } from "../../enums/automation-start";
import { AutomationModes } from "../../models/automation-modes";
import { AutomationProblem } from "../../models/automation-problem";
import { AutomationSentence } from "../../models/automation-sentence";
import type { ModelCatalog } from "../../models/model-catalog";
import type { AutomationStoreService } from "../../services/automation-store.service";
import type { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-automation-dialog",
  imports: [ButtonComponent, CheckboxComponent, DialogComponent, FieldMessageComponent, RadioComponent, RadioGroupComponent, SelectComponent, TextFieldComponent],
  templateUrl: "./automation-dialog.component.html",
  styleUrls: ["../settings-dialog.css", "./automation-dialog.component.css"]
})
export class AutomationDialogComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly variants: typeof ButtonVariant = ButtonVariant;
  protected readonly kinds: typeof AutomationStart = AutomationStart;
  protected readonly repeats: typeof AutomationRepeat = AutomationRepeat;
  protected readonly fields: typeof AutomationField = AutomationField;
  protected readonly medium: DialogSize = DialogSize.Medium;
  protected readonly warning: FieldMessageKind = FieldMessageKind.Warning;
  protected readonly chatHintId: string = "nol-teamrun-automation-chat-hint";
  protected readonly modeHintId: string = "nol-teamrun-automation-mode-hint";
  protected readonly modeHeldId: string = "nol-teamrun-automation-mode-held";
  protected readonly footerNoteId: string = "nol-teamrun-automation-footer-note";
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly injector: Injector = inject(Injector);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly clock: ClockService = inject(ClockService);
  private readonly now: WritableSignal<number> = signal(this.clock.now());
  private readonly zone: string = Intl.DateTimeFormat().resolvedOptions().timeZone;

  public readonly store: InputSignal<ChatStoreService> = input.required<ChatStoreService>();
  public readonly automations: InputSignal<AutomationStoreService> = input.required<AutomationStoreService>();
  public readonly automation: InputSignal<Automation | null> = input<Automation | null>(null);
  public readonly closed: OutputEmitterRef<void> = output<void>();

  private readonly rule: Signal<AutomationRule | null> = computed(() => this.automation()?.rule ?? null);
  protected readonly name: WritableSignal<string> = linkedSignal(() => this.rule()?.name ?? String.empty);
  protected readonly teammateId: WritableSignal<string> = linkedSignal(() => this.rule()?.teammateId
    ?? untracked(() => this.store().lastUsedTeammate()?.id) ?? String.empty);
  protected readonly projectId: WritableSignal<string> = linkedSignal(() => {
    const rule = this.rule();
    return (Object.isNull(rule) ? untracked(() => this.store().selectedProjectId()) : rule.projectId) ?? String.empty;
  });
  protected readonly text: WritableSignal<string> = linkedSignal(() => this.rule()?.text ?? String.empty);
  protected readonly kind: WritableSignal<AutomationStart> = linkedSignal(() => Object.isNullOrUndefined(this.rule()?.watch)
    ? AutomationStart.Time : AutomationStart.GitHub);
  protected readonly repeat: WritableSignal<AutomationRepeat> = linkedSignal(() => this.rule()?.time?.repeat ?? AutomationRepeat.Weekdays);
  protected readonly time: WritableSignal<string> = linkedSignal(() => this.rule()?.time?.time ?? Resources.automationDefaultTime);
  protected readonly date: WritableSignal<string> = linkedSignal(() => this.rule()?.time?.date ?? String.empty);
  protected readonly days: WritableSignal<readonly number[]> = linkedSignal(() => {
    const time = this.rule()?.time ?? null;
    return time?.repeat === AutomationRepeat.Weekdays ? time.days : Resources.automationWorkDays;
  });
  protected readonly hours: WritableSignal<string> = linkedSignal(() => String(this.rule()?.time?.hours ?? Resources.automationDefaultHours));
  protected readonly event: WritableSignal<AutomationEventKind> = linkedSignal(() => this.rule()?.watch?.event ?? AutomationEventKind.CheckFailed);
  protected readonly typedRepository: WritableSignal<string | null> = signal(null);
  private readonly projectRepository: WritableSignal<string | null> = signal(null);
  protected readonly repository: Signal<string> = computed(() => this.typedRepository() ?? this.rule()?.watch?.repository
    ?? this.projectRepository() ?? String.empty);
  protected readonly isOnlyMine: WritableSignal<boolean> = linkedSignal(() => this.rule()?.watch?.isOnlyMine ?? true);
  protected readonly chatId: WritableSignal<string> = linkedSignal(() => this.rule()?.chatId ?? String.empty);
  private readonly chosenMode: WritableSignal<string> = linkedSignal(() => this.rule()?.mode ?? String.empty);
  protected readonly saving: WritableSignal<boolean> = signal(false);
  protected readonly error: WritableSignal<string | null> = signal(null);
  private readonly isAsked: WritableSignal<boolean> = signal(false);
  private readonly catalog: WritableSignal<ModelCatalog | null> = signal(null);
  private readonly chats: WritableSignal<readonly TeammateChatSettings[] | null> = signal([]);
  private readonly isReadingChats: WritableSignal<boolean> = signal(false);

  private readonly teammate: Signal<Teammate | null> = computed(() => this.store().teammate(this.teammateId()));
  private readonly presentId: Signal<string | null> = computed(() => this.teammate()?.id ?? null);
  private readonly chat: Signal<TeammateChatSettings | null> = computed(() => this.chats()?.find(t => t.chatId === this.chatId()) ?? null);
  private readonly answering: Signal<Teammate | null> = computed(() => this.teammate()?.inChat(this.chat()?.settings ?? null) ?? null);
  private readonly provider: Signal<Provider | null> = computed(() => this.store().providers().find(t => t.id === this.answering()?.providerId) ?? null,
    { equal: (t, u) => t?.id === u?.id && t?.kind === u?.kind });
  protected readonly isChatsUnread: Signal<boolean> = computed(() => Object.isNull(this.chats()));
  private readonly modes: Signal<AutomationModes | null> = computed(() => {
    const [catalog, provider, chat] = [this.catalog(), this.provider(), this.chat()];
    if (Object.isNull(catalog) || Object.isNull(provider))
      return null;
    const own = chat?.mode ?? null;
    const chosen = catalog.failed ? own : catalog.keptMode(own, this.store().kinds().find(t => t.id === provider.kind));
    const followed = chat?.followsDefaultMode === true ? null : this.answering()?.mode ?? null;
    return new AutomationModes(catalog, provider, chosen ?? followed);
  });
  protected readonly isModeHeld: Signal<boolean> = computed(() => this.chatId() !== String.empty && (this.isReadingChats() || this.isChatsUnread()));
  protected readonly mode: Signal<string> = computed(() => !this.isModeHeld() && this.modes()?.isOwn(this.chosenMode()) === true
    ? String.empty : this.chosenMode());
  protected readonly isReading: Signal<boolean> = computed(() => !Object.isNull(this.provider()) && Object.isNull(this.catalog())
    || this.chatId() !== String.empty && this.isReadingChats());
  protected readonly modeWarning: Signal<string | null> = computed(() => this.modes()?.warningOf(this.mode() === String.empty ? null : this.mode()) ?? null);
  protected readonly modeNote: Signal<string | null> = computed(() => this.modes()?.noteOf(this.mode() === String.empty ? null : this.mode()) ?? null);
  protected readonly teammateOptions: Signal<readonly SelectOption[]> = computed(() => this.store().teammates()
    .filter(t => !t.temporary || t.id === this.teammateId()).map(t => new SelectOption(t.id, t.name)));
  protected readonly projectOptions: Signal<readonly SelectOption[]> = computed(() => [new SelectOption(String.empty, Resources.automationNoProjectLabel),
    ...this.store().projects().map(t => new SelectOption(t.id, t.name))]);
  protected readonly shownProjectId: Signal<string> = computed(() => this.chatId() === String.empty ? this.projectId()
    : this.store().conversation(this.chatId())?.projectId ?? String.empty);
  protected readonly chatOptions: Signal<readonly SelectOption[]> = computed(() => [new SelectOption(String.empty, Resources.automationOwnChatLabel),
    ...(this.chats() ?? []).filter(t => t.chatId === this.rule()?.chatId || this.isOffered(t.chatId)).map(t => new SelectOption(t.chatId, t.title))]);
  protected readonly modeOptions: Signal<readonly SelectOption[]> = computed(() => {
    const modes = this.modes();
    const mode = this.mode();
    const isHeld = this.isModeHeld();
    const lower = isHeld ? [] : modes?.lower ?? [];
    const kept = mode === String.empty || lower.some(t => t.id === mode) ? [] : [new SelectOption(mode, modes?.nameOf(mode) ?? mode)];
    if (isHeld && kept.length > 0)
      return kept;
    const own = Resources.formatAutomationOwnMode(this.teammate()?.name ?? Resources.automationSomeTeammate, isHeld ? null : modes?.nameOf(null) ?? null);
    return [new SelectOption(String.empty, own), ...kept, ...lower.map(t => new SelectOption(t.id, t.name))];
  });
  protected readonly repeatOptions: readonly SelectOption[] = Object.values(AutomationRepeat).map(t => new SelectOption(t, Resources.automationRepeatLabels[t]));
  protected readonly eventOptions: readonly SelectOption[] = Object.values(AutomationEventKind).map(t => new SelectOption(t, Resources.automationEventLabels[t]));

  private readonly timeProblem: Signal<AutomationProblem | null> = computed(() => {
    const repeat = this.repeat();
    if (repeat === AutomationRepeat.Hours)
      return this.hoursProblem();
    if (repeat === AutomationRepeat.Once && this.date() === String.empty)
      return new AutomationProblem(AutomationField.Date, Resources.automationDateMissing, true);
    if (repeat === AutomationRepeat.Weekdays && this.days().length === 0)
      return new AutomationProblem(AutomationField.Days, Resources.automationDaysMissing, false);
    return this.time() === String.empty ? new AutomationProblem(AutomationField.Time, Resources.automationTimeMissing, true) : null;
  });
  private readonly chosenTime: Signal<AutomationTime | null> = computed(() => {
    const repeat = this.repeat();
    const isHourly = repeat === AutomationRepeat.Hours;
    return Object.isNull(this.timeProblem()) ? new AutomationTime(repeat, isHourly ? null : this.time(), repeat === AutomationRepeat.Once ? this.date() : null,
      repeat === AutomationRepeat.Weekdays ? this.days() : [], isHourly ? Number(this.hours()) : null) : null;
  });
  private readonly nextAt: Signal<number | null> = computed(() => this.chosenTime()?.nextAfter(this.now(), this.zone) ?? null);
  private readonly problems: Signal<readonly AutomationProblem[]> = computed(() => [this.textProblem(), this.nameProblem(),
    this.teammateProblem(), this.startProblem(), this.chatProblem()]
    .filter(t => !Object.isNull(t)));
  private readonly shownProblems: Signal<ReadonlyMap<AutomationField, string>> = computed(() => new Map(this.problems()
    .filter(t => this.isAsked() || !t.isMissing).map(t => [t.field, t.message])));
  protected readonly sentence: Signal<AutomationSentence> = computed(() => {
    const who = this.teammate()?.name ?? Resources.automationSomeTeammate;
    if (this.kind() === AutomationStart.GitHub)
      return new AutomationSentence(Resources.automationWhenOpening, Resources.formatAutomationWhen(this.event(), this.isOnlyMine(),
        this.repository().trim() || Resources.automationSomeRepository), who);
    const time = this.chosenTime();
    if (Object.isNull(time))
      return new AutomationSentence(Resources.automationAtOpening, Resources.automationSomeTime, who);
    return new AutomationSentence(time.repeat === AutomationRepeat.Once ? Resources.automationOnceOpening : Resources.automationEveryOpening,
      Resources.formatAutomationEvery(time, t => this.times.time(t), t => this.times.shortDateTime(t)), who);
  });
  protected readonly next: Signal<string | null> = computed(() => {
    const nextAt = this.nextAt();
    return Object.isNull(nextAt) ? null : Resources.formatAutomationNext(this.times.dayAndTime(nextAt, this.now()));
  });

  public constructor() {
    inject(DestroyRef).onDestroy(this.clock.every(Resources.clockIntervalMilliseconds, () => this.now.set(this.clock.now())));
    effect(() => {
      const provider = this.provider();
      this.catalog.set(null);
      if (!Object.isNull(provider))
        void untracked(() => this.loadAsync(provider));
    });
    effect(() => {
      const teammateId = this.presentId();
      this.chats.set([]);
      this.isReadingChats.set(!Object.isNull(teammateId));
      if (!Object.isNull(teammateId))
        void untracked(() => this.readChatsAsync(teammateId));
    });
    effect(() => {
      const projectId = this.shownProjectId();
      this.projectRepository.set(null);
      void untracked(() => this.readRepositoryAsync(projectId));
    });
  }

  protected messageOf(field: AutomationField): string | null {
    return this.shownProblems().get(field) ?? null;
  }

  protected idOf(field: AutomationField): string | null {
    return this.shownProblems().has(field) ? this.messageIdOf(field) : null;
  }

  protected isWrong(field: AutomationField): true | null {
    return this.shownProblems().has(field) ? true : null;
  }

  protected messageIdOf(field: AutomationField): string {
    return Resources.formatAutomationMessageId(field);
  }

  protected enter(field: WritableSignal<string> | WritableSignal<string | null>, event: Event): void {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
      field.set(event.target.value);
  }

  protected changeTeammate(id: string): void {
    this.teammateId.set(id);
    this.chatId.set(String.empty);
    this.chosenMode.set(String.empty);
  }

  protected changeMode(mode: string): void {
    this.chosenMode.set(mode);
  }

  protected changeKind(value: string | null): void {
    this.kind.set(value === AutomationStart.GitHub ? AutomationStart.GitHub : AutomationStart.Time);
  }

  protected changeRepeat(value: string): void {
    const repeat = Object.values(AutomationRepeat).find(t => t === value);
    if (!Object.isUndefined(repeat))
      this.repeat.set(repeat);
  }

  protected changeEvent(value: string): void {
    const event = Object.values(AutomationEventKind).find(t => t === value);
    if (!Object.isUndefined(event))
      this.event.set(event);
  }

  protected toggleDay(day: number): void {
    this.days.update(t => t.includes(day) ? t.filter(u => u !== day) : [...t, day]);
  }

  protected dismiss(): void {
    if (!this.saving())
      this.closed.emit();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving() || this.isReading())
      return;
    this.isAsked.set(true);
    this.now.set(this.clock.now());
    if (this.problems().length > 0) {
      afterNextRender(() => this.host.querySelector<HTMLElement>(Resources.automationProblemSelector)?.focus(), { injector: this.injector });
      return;
    }
    this.saving.set(true);
    try {
      const refusal = await this.automations().saveAsync(this.automation(), this.chosenRule(),
        this.modes()?.shownAs(AutomationDialogComponent.orNull(this.mode())) ?? null);
      this.error.set(refusal);
      if (Object.isNull(refusal))
        this.closed.emit();
    }
    finally {
      this.saving.set(false);
    }
  }

  private static orNull(value: string): string | null {
    return value === String.empty ? null : value;
  }

  private textProblem(): AutomationProblem | null {
    const text = this.text().trim();
    if (text === String.empty)
      return new AutomationProblem(AutomationField.Text, Resources.automationTextMissing, true);
    return text.length > ProtocolResources.maximumAutomationTextLength
      ? new AutomationProblem(AutomationField.Text, ProtocolResources.automationTextTooLong, false) : null;
  }

  private nameProblem(): AutomationProblem | null {
    const name = this.name().trim();
    if (name === String.empty)
      return new AutomationProblem(AutomationField.Name, Resources.automationNameMissing, true);
    return ProtocolResources.automationNamePattern.test(name) ? null : new AutomationProblem(AutomationField.Name, ProtocolResources.automationNameInvalid, false);
  }

  private teammateProblem(): AutomationProblem | null {
    if (!Object.isNull(this.teammate()))
      return null;
    return new AutomationProblem(AutomationField.Teammate,
      this.teammateOptions().length === 0 ? Resources.automationTeammateMissing : Resources.automationTeammateUnchosen, true);
  }

  private chatProblem(): AutomationProblem | null {
    return this.isChatsUnread() && this.chatId() !== String.empty ? new AutomationProblem(AutomationField.Chat, Resources.automationChatsUnread, false) : null;
  }

  private hoursProblem(): AutomationProblem | null {
    const hours = Number(this.hours());
    return Number.isInteger(hours) && hours >= ProtocolResources.minimumAutomationHours && hours <= ProtocolResources.maximumAutomationHours ? null
      : new AutomationProblem(AutomationField.Hours, Resources.automationHoursWrong, false);
  }

  private startProblem(): AutomationProblem | null {
    if (this.kind() === AutomationStart.GitHub)
      return this.repositoryProblem();
    return this.timeProblem() ?? (Object.isNull(this.nextAt()) ? new AutomationProblem(AutomationField.Date, Resources.automationDatePassed, false) : null);
  }

  private repositoryProblem(): AutomationProblem | null {
    const repository = this.repository().trim();
    if (repository === String.empty)
      return new AutomationProblem(AutomationField.Repository, Resources.automationRepositoryMissing, true);
    return ProtocolResources.automationRepositoryPattern.test(repository) ? null
      : new AutomationProblem(AutomationField.Repository, ProtocolResources.automationRepositoryInvalid, false);
  }

  private isOffered(chatId: string): boolean {
    const chat = this.store().conversation(chatId);
    return !Object.isNull(chat) && !chat.isArchived && (Object.isNull(chat.organizationChat) || chat.organizationChat.teammateId === this.teammateId());
  }

  private chosenRule(): AutomationRule {
    const isTimed = this.kind() === AutomationStart.Time;
    const chatId = AutomationDialogComponent.orNull(this.chatId());
    return new AutomationRule(this.name().trim(), this.teammateId(), Object.isNull(chatId) ? AutomationDialogComponent.orNull(this.projectId()) : null, chatId,
      this.text().trim(), AutomationDialogComponent.orNull(this.mode()) ?? this.modes()?.ownId ?? null, isTimed ? this.chosenTime() : null,
      isTimed ? null : new AutomationWatch(this.event(), this.repository().trim(), this.isOnlyMine()));
  }

  private async readRepositoryAsync(projectId: string): Promise<void> {
    const project = this.store().projects().find(t => t.id === projectId);
    if (Object.isUndefined(project))
      return;
    const repository = await this.automations().repositoryOfAsync(project.rootPath);
    if (this.shownProjectId() === projectId)
      this.projectRepository.set(repository);
  }

  private async readChatsAsync(teammateId: string): Promise<void> {
    const chats = await this.store().listTeammateChatSettings(teammateId);
    if (this.presentId() !== teammateId)
      return;
    this.chats.set(chats);
    this.isReadingChats.set(false);
  }

  private async loadAsync(provider: Provider): Promise<void> {
    const catalog = await this.store().modelCatalogs.load(provider.kind, provider.id);
    if (this.provider()?.id === provider.id)
      this.catalog.set(catalog);
  }
}
