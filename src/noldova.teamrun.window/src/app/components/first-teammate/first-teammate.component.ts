/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component,
  ElementRef,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
  type WritableSignal,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild
} from "@angular/core";

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { AuthStatus, type ChatInheritance, Harness, NameOrder, type Provider, type Teammate, TeammateCreateParams, TeammateName } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, DialogService, FieldMessageComponent, SelectComponent, SelectOption, TextFieldComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { ReminderStoreService } from "../../services/reminder-store.service";
import { ProviderStepComponent } from "../provider-step/provider-step.component";
import { TeammateDialogComponent } from "../teammate-dialog/teammate-dialog.component";

@Component({
  selector: "nol-teamrun-first-teammate",
  imports: [ButtonComponent, FieldMessageComponent, ProviderStepComponent, SelectComponent, TextFieldComponent],
  templateUrl: "./first-teammate.component.html",
  styleUrls: ["../settings-dialog.css", "./first-teammate.component.css"]
})
export class FirstTeammateComponent {
  private static count: number = 0;

  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly outlined: ButtonVariant = ButtonVariant.Outlined;
  private readonly dialogs: DialogService = inject(DialogService);

  public readonly store: InputSignal<ChatStoreService> = input.required<ChatStoreService>();
  public readonly context: InputSignal<IWindowPartContext> = input.required<IWindowPartContext>();
  public readonly chatId: InputSignal<string | null> = input<string | null>(null);
  public readonly closed: OutputEmitterRef<void> = output<void>();

  private readonly nameField: Signal<ElementRef<HTMLInputElement>> = viewChild.required("nameField", { read: ElementRef });

  private readonly providers: Signal<readonly Provider[]> = computed(() => {
    const kinds = this.store().kinds();
    const sorted = NameOrder.sort(this.store().enabledProviders(), t => kinds.find(u => u.id === t.kind)?.displayName ?? t.kind, t => t.label);
    return [...sorted.filter(t => !FirstTeammateComponent.isSignedOut(t)), ...sorted.filter(t => FirstTeammateComponent.isSignedOut(t))];
  });
  protected readonly providerId: WritableSignal<string> = linkedSignal(() => untracked(() => this.startingProvider())?.id ?? String.empty);
  protected readonly name: WritableSignal<string> = linkedSignal(() => {
    const provider = untracked(() => this.startingProvider());
    return Object.isUndefined(provider) ? String.empty : Resources.firstTeammateNames.get(provider.kind) ?? provider.label;
  });
  protected readonly providerOptions: Signal<readonly SelectOption[]> = computed(() => {
    const kinds = this.store().kinds();
    return this.providers().map(t => new SelectOption(t.id, Resources.formatProviderChoice(t.label, kinds.find(u => u.id === t.kind)?.displayName ?? t.kind)));
  });
  protected readonly signedOut: Signal<Provider | null> = computed(() =>
    this.providers().find(t => t.id === this.providerId() && FirstTeammateComponent.isSignedOut(t)) ?? null);
  protected readonly signedOutText: Signal<string> = computed(() => {
    const kind = this.signedOut()?.kind ?? String.empty;
    return Resources.formatSignedOutKind(this.store().kinds().find(t => t.id === kind)?.displayName ?? kind);
  });
  protected readonly reportSignIn: (message: string) => void = t => this.error.set(t);
  protected readonly mention: Signal<string> = computed(() => String.isNullOrWhitespace(this.name()) ? String.empty : Resources.formatMention(this.name().trim()));
  protected readonly saving: WritableSignal<boolean> = signal(false);
  protected readonly error: WritableSignal<string | null> = signal(null);
  private readonly number: number = FirstTeammateComponent.count++;
  protected readonly titleId: string = `${Resources.firstTeammateTitleIdPrefix}${this.number}`;
  protected readonly messageId: string = `${Resources.firstTeammateMessageIdPrefix}${this.number}`;
  protected readonly waiting: Signal<string | null> = computed(() => {
    const chatId = this.chatId();
    return Object.isNull(chatId) ? null
      : Resources.formatGoesOnThen(this.store().waitingOf(chatId).length, ReminderStoreService.of(this.context()).remindersOf(chatId).length);
  });
  protected readonly isNameValid: Signal<boolean> = computed(() => FirstTeammateComponent.isValidName(this.name().trim()));
  protected readonly isNameMarked: Signal<boolean> = computed(() => !String.isNullOrWhitespace(this.name()) && !this.isNameValid() || !Object.isNull(this.takenName()));
  private readonly takenName: WritableSignal<string | null> = signal(null);
  private readonly report: (message: string, takenName: string | null) => void = (t, u) => {
    this.error.set(t);
    this.takenName.set(u);
  };
  protected readonly canStart: Signal<boolean> = computed(() => this.isNameValid() && this.providerId().length > 0 && !this.saving());

  public constructor() {
    effect(() => {
      const chatId = this.chatId();
      if (!Object.isNull(chatId))
        untracked(() => ReminderStoreService.of(this.context()).watch(chatId));
    });
  }

  protected editName(): void {
    this.error.set(null);
    this.takenName.set(null);
    this.name.set(this.nameField().nativeElement.value);
  }

  protected changeProvider(id: string): void {
    this.providerId.set(id);
  }

  protected chooseNow(): void {
    const dialog = this.dialogs.open(TeammateDialogComponent, ".nol-teamrun-teammate-name");
    dialog.componentRef?.setInput("store", this.store());
    dialog.componentRef?.setInput("first", true);
    dialog.componentRef?.setInput("draftName", this.name().trim());
    dialog.componentRef?.setInput("draftProviderId", this.providerId());
    const inherited = this.inheritance();
    dialog.componentRef?.setInput("inheritance", inherited?.providerId === this.providerId() ? inherited : null);
    dialog.componentInstance?.created.subscribe(t => this.startWith(t));
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected async start(event: globalThis.Event): Promise<void> {
    event.preventDefault();
    this.saving.set(true);
    this.error.set(null);
    this.takenName.set(null);
    const teammate = await this.store().createTeammate(new TeammateCreateParams(this.name().trim(), null, this.providerId(), Harness.Provider, null, null, null, null, null),
      this.report);
    this.saving.set(false);
    if (!Object.isNull(teammate))
      this.startWith(teammate);
  }

  protected dismiss(): void {
    this.closed.emit();
  }

  private startWith(teammate: Teammate): void {
    const chatId = this.chatId();
    if (Object.isNull(chatId))
      void ConversationActions.start(this.context(), this.store(), null, teammate.id);
    else
      void this.store().chooseResponder(chatId, teammate.id);
    this.closed.emit();
  }

  private inheritance(): ChatInheritance | null {
    const chatId = this.chatId();
    return Object.isNull(chatId) ? null : this.store().conversation(chatId)?.inheritance ?? null;
  }

  private startingProvider(): Provider | undefined {
    const providers = this.store().enabledProviders();
    const inherited = this.inheritance() ?? this.store().recentConversations().find(t => !Object.isNull(t.inheritance))?.inheritance;
    const kept = providers.find(t => t.id === inherited?.providerId);
    const first = FirstTeammateComponent.firstOf(providers);
    return Object.isUndefined(kept) || FirstTeammateComponent.isSignedOut(kept) && first?.authStatus === AuthStatus.LoggedIn ? first : kept;
  }

  private static firstOf(providers: readonly Provider[]): Provider | undefined {
    const sorted = providers.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
    return sorted.find(t => t.authStatus === AuthStatus.LoggedIn) ?? sorted[0];
  }

  private static isSignedOut(provider: Provider): boolean {
    return Resources.signInStatuses.includes(provider.authStatus);
  }

  private static isValidName(name: string): boolean {
    try {
      TeammateName.validate(name);
      return true;
    }
    catch {
      return false;
    }
  }
}
