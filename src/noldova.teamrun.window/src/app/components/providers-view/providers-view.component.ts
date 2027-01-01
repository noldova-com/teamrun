/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  type Signal,
  signal,
  untracked,
  viewChildren,
  type WritableSignal
} from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type AccountOrder, AuthStatus, type DiscoveredProfile, NameOrder, ProfileFolderPath, type Provider, type ProviderKindInstallation, ProviderKindInstallState,
  type ProviderRemovalEffect }
  from "@noldova/teamrun.protocol";
import {
  AnnouncementPoliteness,
  Announcer,
  ButtonComponent,
  ButtonSize,
  ButtonVariant,
  CheckboxComponent,
  ConfigurationTableComponent,
  IconButtonComponent,
  LinkOpenEvent,
  SectionHeaderActionDirective,
  SectionHeaderComponent,
  SpinnerComponent,
  SwitchComponent,
  TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ProjectsGroup } from "../../enums/projects-group";
import type { AccountOrderView } from "../../models/account-order-view";
import { FocusAfterDelete } from "../../models/focus-after-delete";
import type { ProviderFoundRow } from "../../models/provider-found-row";
import type { ProviderGroup } from "../../models/provider-group";
import { ProviderInstallLine } from "../../models/provider-install-line";
import { ProviderListGroup } from "../../models/provider-list-group";
import { ProviderTerminalLine } from "../../models/provider-terminal-line";
import type { ProviderRow } from "../../models/provider-row";
import type { ResetChoice } from "../../models/reset-choice";
import { ResetNote } from "../../models/reset-note";
import { AccountOrderReader } from "../../services/account-order.reader";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { FormatterService } from "../../services/formatter.service";
import { ProjectsLayoutService } from "../../services/projects-layout.service";
import { ProviderRemovalLines } from "../../services/provider-removal-lines";
import { ProviderRows } from "../../services/provider-rows";
import { SignInChecksService } from "../../services/sign-in-checks.service";
import { TimeFormatService } from "../../services/time-format.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { FirstTeammateComponent } from "../first-teammate/first-teammate.component";
import { ProviderAddComponent } from "../provider-add/provider-add.component";
import { ProviderListComponent } from "../provider-list/provider-list.component";
import { ProviderMenuComponent } from "../provider-menu/provider-menu.component";
import { ProviderStepComponent } from "../provider-step/provider-step.component";
import { ProviderTerminalComponent } from "../provider-terminal/provider-terminal.component";

@Component({
  selector: "nol-teamrun-providers-view",
  imports: [ButtonComponent, CheckboxComponent, ConfigurationTableComponent, FirstTeammateComponent, IconButtonComponent, ProviderAddComponent,
    ProviderListComponent, ProviderMenuComponent, ProviderStepComponent, ProviderTerminalComponent, SectionHeaderActionDirective, SectionHeaderComponent,
    SpinnerComponent, SwitchComponent, TooltipDirective],
  providers: [ChatStoreService.provider, ProjectsLayoutService.provider],
  templateUrl: "./providers-view.component.html",
  styleUrls: ["../settings-view.css", "../failure-row.css", "./providers-view.component.css"]
})
export class ProvidersViewComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly outlined: ButtonVariant = ButtonVariant.Outlined;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly states: typeof ProviderKindInstallState = ProviderKindInstallState;
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  protected readonly groups: Signal<readonly ProviderGroup[]> = computed(() => {
    const providers = this.store.providers();
    return this.builder.kindsInOrder(providers.map(t => t.kind))
      .map(kind => this.builder.groupOf(kind, providers.filter(t => t.kind === kind)));
  });
  protected readonly orders: Signal<ReadonlyMap<string, AccountOrderView>> = computed(() => new Map([...new Set(this.store.providers().map(t => t.kind))]
    .flatMap(t => {
      const view = this.orderReader.read(t, this.builder.kindNameOf(t));
      return Object.isNull(view) ? [] : [[t, view] as const];
    })));
  private readonly orderedAccounts: Signal<string> = computed(() => {
    const ordered = this.store.accountOrders().filter(t => t.enabled).flatMap(t => t.accounts);
    return ordered.filter(t => Object.isNull(this.store.providerStopReason(t))).join(Resources.limitPoolSeparator);
  });
  protected readonly yourGroups: Signal<readonly ProviderListGroup[]> = computed(() => this.groups().filter(t => t.rows.some(u => u.provider.enabled))
    .map(t => this.headed(t, t.rows.filter(u => u.provider.enabled))));
  protected readonly disabledGroups: Signal<readonly ProviderListGroup[]> = computed(() => {
    const headed = new Set(this.yourGroups().map(t => t.kind));
    return this.groups().filter(t => t.rows.some(u => !u.provider.enabled)).map(t => {
      const rows = t.rows.filter(u => !u.provider.enabled);
      return headed.has(t.kind) || t.installation?.state === ProviderKindInstallState.Installing ? new ProviderListGroup(t.kind, t.name, rows, [])
        : this.headed(t, rows);
    });
  });
  protected readonly disabledCount: Signal<number> = computed(() => this.disabledGroups().reduce((sum, t) => sum + t.count, 0));
  protected readonly disabledOpen: Signal<boolean> = computed(() => this.layout.layout().isGroupCollapsed(ProjectsGroup.OpenDisabledProviders));
  protected readonly installs: Signal<readonly ProviderInstallLine[]> = computed(() => this.installing()
    .filter(t => !this.yourGroups().some(u => u.kind === t.installation.kind)));
  protected readonly rows: Signal<readonly ProviderRow[]> = computed(() => this.groups().flatMap(t => t.rows));
  protected readonly found: Signal<readonly ProviderFoundRow[]> = computed(() => {
    const providers = this.store.providers();
    const checking = this.checkingKinds();
    const left = this.profiles().filter(t => !providers.some(u => ProfileFolderPath.isSame(u.profileDir, t.profileDir)));
    return NameOrder.sort(left, t => t.label).map(t => this.builder.foundRowOf(t, checking.has(t.kind)));
  });
  protected readonly foundGroups: Signal<readonly ProviderListGroup[]> = computed(() => {
    const found = this.found();
    return this.builder.kindsInOrder(found.map(t => t.profile.kind))
      .map(kind => new ProviderListGroup(kind, this.builder.kindNameOf(kind), [], found.filter(t => t.profile.kind === kind)));
  });
  protected readonly terminals: Signal<readonly ProviderTerminalLine[]> = computed(() => {
    const sessions = this.store.terminalSessions();
    const hidden = this.hiddenTerminals();
    return this.rows().flatMap(t => {
      const session = sessions.get(t.provider.id);
      return this.store.openSignInTerminals().has(t.provider.id) && !Object.isUndefined(session) && !hidden.has(session)
        ? [new ProviderTerminalLine(t.provider.id, session, Resources.formatSignInTerminal(t.provider.label, this.builder.kindNameOf(t.provider.kind)))]
        : [];
    });
  });
  protected readonly installTerminals: Signal<readonly ProviderTerminalLine[]> = computed(() => {
    const sessions = this.store.terminalSessions();
    const hidden = this.hiddenTerminals();
    return this.store.kinds().filter(t => !(this.addOpen() && t.id === this.addKind())).flatMap(t => {
      const session = sessions.get(t.id);
      return Object.isUndefined(session) || hidden.has(session) ? [] : [new ProviderTerminalLine(t.id, session, Resources.formatTerminalInstallTitle(t.displayName))];
    });
  });
  protected readonly searching: Signal<boolean> = computed(() => this.searchRunning() || (!this.store.kindsLoaded() && !this.store.kindsFailed()));
  protected readonly checking: WritableSignal<boolean> = signal(false);
  protected readonly foundOpen: Signal<boolean> = computed(() => !this.layout.layout().isGroupCollapsed(ProjectsGroup.FoundProviders));
  protected readonly checkingUpdates: WritableSignal<boolean> = signal(false);
  protected readonly adding: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly lookingFor: Signal<string> = computed(() => Resources.formatLookingFor(this.store.kinds().map(t => t.displayName)));
  protected readonly searched: Signal<string> = computed(() => {
    if (this.searchFailed())
      return Resources.searchFailedLabel;
    const at = this.searchedAt();
    return Object.isNull(at) ? Resources.notSearchedLabel : Resources.formatSearched(this.agoOf(at));
  });
  protected readonly foundEmpty: Signal<string> = computed(() => {
    if (this.searching())
      return this.lookingFor();
    if (this.searchFailed())
      return Resources.searchFailedText;
    if (Object.isNull(this.searchedAt()))
      return Resources.notSearchedText;
    return this.store.providers().length > 0 ? Resources.noneElseFound : Resources.noneFound;
  });
  protected readonly checkable: Signal<readonly string[]> = computed(() => this.store.enabledProviders()
    .filter(t => this.store.hasKind(t.kind) && !this.store.signingIn().has(t.id)).map(t => t.id));
  protected readonly finishing: WritableSignal<boolean> = signal(false);
  protected readonly canContinue: Signal<boolean> = computed(() => this.store.enabledProviders().some(t => t.authStatus === AuthStatus.LoggedIn));
  protected readonly continueNote: Signal<string | null> = computed(() => {
    const failed = this.canContinue() ? undefined : this.rows().find(t => t.provider.enabled && t.isError);
    return Object.isUndefined(failed) ? null : Resources.formatLiveStatus(failed.provider.label, failed.account);
  });
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly report: (message: string) => void = t => this.error.set(t);
  protected readonly addOpen: WritableSignal<boolean> = signal(false);
  protected readonly addKind: WritableSignal<string | null> = signal(null);
  protected readonly chooseFolder: () => Promise<string | null> = () => this.context.chooseFolderAsync();
  protected readonly asking: WritableSignal<string | null> = signal(null);
  protected readonly resetAsked: WritableSignal<ResetChoice | null> = signal(null);
  protected readonly asked: Signal<string | null> = computed(() => this.resetAsked()?.provider.id ?? this.asking());
  protected readonly usingResets: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly resetNotes: WritableSignal<ReadonlyMap<string, ResetNote>> = signal(new Map());
  protected readonly question: Signal<string> = computed(() => {
    const reset = this.resetAsked();
    if (!Object.isNull(reset))
      return reset.question;
    const provider = this.store.providers().find(t => t.id === this.asking());
    return Resources.formatRemoveQuestion(Object.isUndefined(provider) ? [] : this.removals.linesOf(provider, this.removalEffects()));
  });
  protected readonly questionIdOf: (providerId: string) => string = ProviderListComponent.questionIdOf;
  protected readonly askRemove: (provider: Provider) => void = t => void this.askRemoveAsync(t);
  protected readonly setEnabled: (provider: Provider, enabled: boolean) => void = (t, enabled) => void this.moveToPart(t.id, enabled);
  private readonly removalEffects: WritableSignal<readonly ProviderRemovalEffect[]> = signal([]);
  private readonly installing: Signal<readonly ProviderInstallLine[]> = computed(() => [...this.store.installations().values()]
    .filter(t => t.state === ProviderKindInstallState.Installing && !(this.addOpen() && t.kind === this.addKind())).map(t => {
      const name = this.builder.kindNameOf(t.kind);
      return new ProviderInstallLine(t, name, Resources.formatKindInstalling(name, t));
    }));
  private readonly profiles: WritableSignal<readonly DiscoveredProfile[]> = signal([]);
  private readonly checkingKinds: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly hiddenTerminals: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly shownTerminals: Signal<readonly ProviderTerminalComponent[]> = viewChildren(ProviderTerminalComponent);
  private readonly searchRunning: WritableSignal<boolean> = signal(false);
  private readonly searchedAt: WritableSignal<number | null> = signal(null);
  private readonly searchFailed: WritableSignal<boolean> = signal(false);
  private readonly clock: ClockService = inject(ClockService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly now: WritableSignal<number> = signal(this.clock.now());
  private readonly orderReader: AccountOrderReader = new AccountOrderReader(this.store, inject(UsageFormatterService),
    inject(FormatterService), this.now);
  private readonly builder: ProviderRows = new ProviderRows(this.store, inject(UsageFormatterService), navigator.platform, this.now);
  private readonly removals: ProviderRemovalLines = new ProviderRemovalLines(this.store, this.builder);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly layout: ProjectsLayoutService = inject(ProjectsLayoutService);
  private readonly injector: Injector = inject(Injector);
  private readonly signInChecks: SignInChecksService = inject(SignInChecksService);
  private readonly signInsOpened: Set<string> = new Set();
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly plansOpened: Set<string> = new Set();
  private plansAsked: Map<string, number> | null = null;
  private readonly updateChoice: Signal<JsonValue | undefined> = this.settingOf(Resources.providerUpdatesSetting);
  private readonly updateChecks: Signal<JsonValue | undefined> = this.settingOf(Resources.updateChecksSetting);
  private readonly ownUpdates: Signal<string> = computed(() => {
    if (this.updateChecks() === Resources.updateChecksOnRequest)
      return Resources.kindUpdateChecksOff;
    return this.updateChoice() === Resources.providerUpdatesAsk ? Resources.kindAsksToUpdate : Resources.kindUpdatesItself;
  });
  private readonly unseenResetNotes: Set<string> = new Set();
  private readonly resetKinds: Signal<ReadonlySet<string>> = computed(() => new Set(this.store.kinds().filter(t => t.offersUsageResets).map(t => t.id)));
  private readonly isShown: Signal<boolean> = inject(WindowPartTokens.shown, { optional: true }) ?? signal(true);
  private announced: ReadonlyMap<string, string> = new Map();

  public constructor() {
    void this.store.refreshInstallations();
    const opened = effect(() => {
      if (!this.store.kindsLoaded())
        return;
      opened.destroy();
      untracked(() => void this.search());
    });
    this.destroyRef.onDestroy(this.clock.every(Resources.minuteMilliseconds, () => this.tick()));
    this.store.showFirstTeammateStep(false);
    const keyed = effect(() => {
      if (!this.store.providers().some(t => !Object.isNull(t.apiKeyId)))
        return;
      keyed.destroy();
      untracked(() => void this.store.listApiKeys().catch(() => undefined));
    });
    effect(() => {
      if (!this.isShown())
        return;
      this.plansOpened.clear();
      this.signInsOpened.clear();
      untracked(() => this.dropResetNotes(() => true));
      this.unseenResetNotes.clear();
    });
    effect(() => {
      const kinds = this.resetKinds();
      for (const provider of this.isShown() ? this.withPlans() : [])
        untracked(() => this.readPlan(provider, kinds.has(provider.kind)));
    });
    effect(() => {
      const ids = this.isShown() ? this.orderedAccounts() : String.empty;
      untracked(() => this.store.providers().filter(t => ids.split(Resources.limitPoolSeparator).includes(t.id))
        .forEach(t => void this.store.modelCatalogs.load(t.kind, t.id)));
    });
    effect(() => {
      const ids = this.isShown() && this.store.kindsLoaded() ? this.checkable() : [];
      untracked(() => void this.checkOpened(ids));
    });
    effect(() => {
      const live = new Map<string, string>();
      for (const installing of this.installing())
        live.set(JSON.stringify([installing.installation.kind]), Resources.formatLiveStatus(installing.name, Resources.installActionOf(installing.installation)));
      for (const row of this.rows())
        if (!Object.isNull(row.announcement))
          live.set(JSON.stringify([row.provider.kind, row.provider.id]), row.announcement);
      untracked(() => live.forEach((text, key) => {
        if (this.announced.get(key) !== text)
          this.announcer.announce(text, AnnouncementPoliteness.Polite);
      }));
      this.announced = live;
    });
  }

  private withPlans(): readonly Provider[] {
    return this.store.providers().filter(t => t.enabled && t.authStatus === AuthStatus.LoggedIn);
  }

  private readPlan(provider: Provider, offersResets: boolean): void {
    const account = this.store.plans.accountOf(provider.id);
    const asked = this.plansAsked?.get(provider.id);
    if (!Object.isUndefined(asked) && (asked === account || this.store.planUsagesOf(provider.kind, provider.id).length > 0))
      return;
    this.plansAsked?.set(provider.id, account);
    const now = this.clock.now();
    if (offersResets && !this.plansOpened.has(provider.id)) {
      this.plansOpened.add(provider.id);
      if (this.store.plans.readIfOlder(provider, now, Resources.planOpenedReadMilliseconds))
        return;
    }
    this.store.plans.readOnce(provider, now);
  }

  private async waitForNewPlans(): Promise<void> {
    if (this.destroyRef.destroyed)
      return;
    await new Promise<void>(resolve => afterNextRender(() => resolve(), { injector: this.injector }));
    await Promise.all(this.withPlans().map(t => this.store.plans.whenRead(t.id)));
  }

  private tick(): void {
    const now = this.clock.now();
    this.now.set(now);
    if (!this.isShown())
      return;
    const read = new Set(this.withPlans()
      .filter(t => this.resetKinds().has(t.kind) && this.store.plans.readIfOlder(t, now, Resources.planReadMilliseconds)).map(t => t.id));
    this.dropResetNotes(t => read.has(t));
  }

  private dropResetNotes(isOver: (providerId: string) => boolean): void {
    const using = this.usingResets();
    this.resetNotes.update(t => new Map([...t].filter(([id]) => !isOver(id) || using.has(id) || this.unseenResetNotes.has(id))));
  }

  protected async retryKinds(): Promise<void> {
    if (!this.store.loadingKinds())
      await this.store.initialize();
  }

  protected async search(): Promise<void> {
    this.error.set(null);
    this.searchRunning.set(true);
    const [, ...finished] = await Promise.all([this.store.refreshTools(this.report), ...this.store.kinds().map(t => this.searchKind(t.id))]);
    this.searchFailed.set(finished.includes(false));
    this.searchedAt.set(this.clock.now());
    this.now.set(this.clock.now());
    this.searchRunning.set(false);
  }

  protected openFound(open: boolean): void {
    this.layout.collapseGroup(ProjectsGroup.FoundProviders, !open);
  }

  protected openDisabled(open: boolean): void {
    this.layout.collapseGroup(ProjectsGroup.OpenDisabledProviders, open);
  }

  protected openUpdateSites(event: MouseEvent): void {
    if (event.type === Resources.auxclickEventName && event.button !== Resources.middleButton)
      return;
    this.error.set(null);
    const opened = new LinkOpenEvent(Resources.updateSitesLink, event);
    void this.store.openPage(opened.url, opened.gesture, this.report);
  }

  protected async checkUpdates(): Promise<void> {
    this.error.set(null);
    this.checkingUpdates.set(true);
    await this.store.checkInstallations(this.report);
    this.checkingUpdates.set(false);
  }

  protected async checkAll(): Promise<void> {
    this.checking.set(true);
    this.dropResetNotes(() => true);
    const known = this.withPlans();
    this.plansAsked = new Map(known.map(t => [t.id, this.store.plans.accountOf(t.id)]));
    const plans = known.map(t => this.store.plans.readAgain(t, this.clock.now()));
    await Promise.all([...plans, this.store.checkInstallations(this.report), this.checkSignIns(this.checkable(), this.report)]);
    await this.waitForNewPlans();
    this.plansAsked = null;
    this.now.set(this.clock.now());
    this.checking.set(false);
  }

  private async checkOpened(ids: readonly string[]): Promise<void> {
    const opened = ids.filter(t => !this.signInsOpened.has(t));
    opened.forEach(t => this.signInsOpened.add(t));
    const due = this.store.enabledProviders().filter(t => opened.includes(t.id) && this.signInChecks.isDue(t, this.store.checkAskedAt(t.id)));
    await this.checkSignIns(due.map(t => t.id));
  }

  private async checkSignIns(ids: readonly string[], report?: (message: string) => void): Promise<void> {
    const left = [...ids];
    left.forEach(t => this.signInChecks.start(t));
    const checkNext = async (): Promise<void> => {
      for (let id = left.shift(); !Object.isUndefined(id); id = left.shift())
        await this.store.recheckSignIn(id, report);
    };
    await Promise.all(Array.from({ length: Resources.providerChecksAtOnce }, checkNext));
  }

  private async moveToPart(providerId: string, enabled: boolean): Promise<void> {
    const control = document.activeElement;
    this.error.set(null);
    await this.store.setProviderEnabled(providerId, enabled, this.report);
    FocusAfterDelete.later(this.injector, control, () => this.isFolded(providerId) ? null : this.rowPart(providerId, ".nol-teamrun-row-menu"),
      () => this.host.nativeElement.querySelector<HTMLElement>(".nol-teamrun-disabled-header button"));
  }

  protected orderOf(provider: Provider): AccountOrderView | null {
    return provider.enabled ? this.orders().get(provider.kind) ?? null : null;
  }

  protected leaveOutOf(provider: Provider): (() => void) | null {
    const order = this.orderOf(provider)?.order ?? null;
    return Object.isNull(order) || !order.enabled || !order.accounts.includes(provider.id) || this.enabledIn(order) < 3 ? null
      : () => void this.leaveOut(order, provider, true);
  }

  protected saveOrder(order: AccountOrder): Promise<boolean> {
    this.error.set(null);
    return this.store.saveAccountOrder(order, this.report);
  }

  protected async switchOrder(order: AccountOrder, enabled: boolean): Promise<void> {
    const control = document.activeElement;
    await this.saveOrder(order.with({ enabled }));
    this.keepFocus(control, () => this.host.nativeElement.querySelector<HTMLElement>(`[data-kind="${CSS.escape(order.kind)}"] .nol-teamrun-row-menu`));
  }

  protected leaveOut(order: AccountOrder, provider: Provider, isOut: boolean): Promise<boolean> {
    return this.saveOrder(order.with({ leftOut: isOut ? [...order.leftOut, provider.id] : order.leftOut.filter(t => t !== provider.id) }));
  }

  protected async include(order: AccountOrder, provider: Provider): Promise<void> {
    const control = document.activeElement;
    await this.leaveOut(order, provider, false);
    this.keepFocus(control, () => this.rowPart(provider.id, ".nol-teamrun-row-menu"));
  }

  protected async useAccount(provider: Provider): Promise<void> {
    const control = document.activeElement;
    this.error.set(null);
    await this.store.useAccount(provider.id, this.report);
    this.keepFocus(control, () => this.rowPart(provider.id, ".nol-teamrun-row-menu"));
  }

  protected canMove(provider: Provider, by: number): boolean {
    return !Object.isUndefined(this.besideInOrder(provider, by));
  }

  protected async moveAccount(order: AccountOrder, provider: Provider, by: number): Promise<void> {
    const other = this.besideInOrder(provider, by);
    if (Object.isUndefined(other))
      return;
    const swapped = order.providerIds.map(t => t === provider.id ? other.id : t === other.id ? provider.id : t);
    await this.saveOrder(order.with({ providerIds: swapped }));
    const selectors = by < 0 ? [".nol-teamrun-account-up", ".nol-teamrun-account-down"] : [".nol-teamrun-account-down", ".nol-teamrun-account-up"];
    afterNextRender(() => selectors.map(t => this.rowPart(provider.id, `${t}:not(:disabled)`)).find(t => !Object.isNullOrUndefined(t))?.focus(),
      { injector: this.injector });
  }

  private keepFocus(control: Element | null, after: () => HTMLElement | null): void {
    FocusAfterDelete.later(this.injector, control, () => control instanceof HTMLElement && control.isConnected ? control : null, after);
  }

  private enabledIn(order: AccountOrder): number {
    return this.store.providers().filter(t => t.enabled && order.accounts.includes(t.id)).length;
  }

  private besideInOrder(provider: Provider, by: number): Provider | undefined {
    const shown = this.store.providers().filter(t => t.kind === provider.kind && t.enabled);
    return shown[shown.findIndex(t => t.id === provider.id) + by];
  }

  private isFolded(providerId: string): boolean {
    return !this.disabledOpen() && this.store.providers().some(t => t.id === providerId && !t.enabled);
  }

  private settingOf(name: string): Signal<JsonValue | undefined> {
    const value = signal(this.context.readSetting(name));
    this.destroyRef.onDestroy(this.context.onSettingChanged(name, t => value.set(t)));
    return value;
  }

  protected async addFound(row: ProviderFoundRow): Promise<void> {
    this.error.set(null);
    const profile = row.profile;
    const next = this.foundAdds().findIndex(t => t.dataset["profile"] === profile.profileDir);
    this.adding.update(t => new Set([...t, profile.profileDir]));
    const added = await this.store.addProvider(profile.kind, profile.label, profile.profileDir, this.report, false);
    this.adding.update(t => new Set([...t].filter(u => u !== profile.profileDir)));
    afterNextRender(() => this.focusAfterAdd(profile, added, next), { injector: this.injector });
  }

  protected hideTerminal(sessionId: string): void {
    this.hiddenTerminals.update(t => new Set([...t, sessionId]));
  }

  protected isTerminalOpen(providerId: string): boolean {
    return this.terminals().some(t => t.providerId === providerId);
  }

  protected showTerminal(providerId: string): void {
    const session = this.store.terminalSessions().get(providerId);
    this.hiddenTerminals.update(t => new Set([...t].filter(u => u !== session)));
    afterNextRender(() => this.shownTerminals().filter(t => t.sessionId() === session).forEach(t => t.focus()), { injector: this.injector });
  }

  protected cancelInstall(kind: string): void {
    this.error.set(null);
    void this.store.cancelInstall(kind, this.report);
  }

  protected updateKind(kind: string, version: string): void {
    this.error.set(null);
    void this.store.updateKind(kind, version, this.report);
  }

  protected updateOf(group: ProviderListGroup): string | null {
    return group.installation?.state === ProviderKindInstallState.Installed ? group.installation.update : null;
  }

  protected async skip(): Promise<void> {
    if (await this.finish())
      this.context.closeDocument(Resources.providersDocumentName, Resources.providersDocumentInstance);
  }

  protected async continue(): Promise<void> {
    if (await this.finish())
      this.store.showFirstTeammateStep(true);
  }

  protected add(): void {
    this.addOpen.set(true);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(".nol-teamrun-kind-card.nol-teamrun-chosen")?.focus(), { injector: this.injector });
  }

  protected closeAdd(): void {
    this.addOpen.set(false);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(".nol-teamrun-add")?.focus(), { injector: this.injector });
  }

  private async finish(): Promise<boolean> {
    this.error.set(null);
    this.finishing.set(true);
    const finished = await this.store.finishFirstLaunch(this.report);
    this.finishing.set(false);
    return finished;
  }

  private async askRemoveAsync(provider: Provider): Promise<void> {
    this.error.set(null);
    const effects = await this.store.previewProviderRemoval(provider.id, this.report);
    if (Object.isNull(effects) || this.destroyRef.destroyed)
      return;
    this.removalEffects.set(effects);
    this.resetAsked.set(null);
    this.asking.set(provider.id);
    afterNextRender(() => this.focusIn(provider.id, ".nol-teamrun-keep"), { injector: this.injector });
  }

  protected keep(provider: Provider): void {
    this.asking.set(null);
    afterNextRender(() => this.focusIn(provider.id, ".nol-teamrun-row-menu"), { injector: this.injector });
  }

  protected askReset(reset: ResetChoice): void {
    this.asking.set(null);
    this.resetAsked.set(reset);
    this.noteReset(reset.provider.id, null);
    afterNextRender(() => this.focusIn(reset.provider.id, ".nol-teamrun-keep"), { injector: this.injector });
  }

  protected keepReset({ provider, resetId }: ResetChoice): void {
    this.resetAsked.set(null);
    afterNextRender(() => this.focusIn(provider.id, `.nol-teamrun-use-reset[data-reset="${CSS.escape(resetId ?? "")}"]`, ".nol-teamrun-resets-toggle",
      ".nol-teamrun-row-menu"), { injector: this.injector });
  }

  protected async useReset({ provider, resetId }: ResetChoice): Promise<void> {
    this.resetAsked.set(null);
    this.usingResets.update(t => new Set(t).add(provider.id));
    this.noteReset(provider.id, new ResetNote(Resources.usingResetText));
    afterNextRender(() => this.focusIn(provider.id, ".nol-teamrun-row-menu"), { injector: this.injector });
    await this.store.useUsageReset(provider.kind, provider.id, resetId, () => this.clock.now(), t => {
      this.noteReset(provider.id, t);
      this.store.plans.note(provider.id, this.clock.now());
      if (!this.isShown())
        this.unseenResetNotes.add(provider.id);
      this.announcer.announce(t.text, AnnouncementPoliteness.Polite);
    });
    this.usingResets.update(t => new Set([...t].filter(u => u !== provider.id)));
  }

  private noteReset(providerId: string, note: ResetNote | null): void {
    this.resetNotes.update(t => new Map([...[...t].filter(([id]) => id !== providerId), ...Object.isNull(note) ? [] : [[providerId, note] as const]]));
  }

  protected async remove(provider: Provider): Promise<void> {
    const control = document.activeElement;
    this.asking.set(null);
    this.error.set(null);
    const ids = [...this.host.nativeElement.querySelectorAll<HTMLElement>(".nol-teamrun-item[data-provider]")].map(t => t.dataset["provider"]);
    const at = ids.indexOf(provider.id);
    const neighbour = ids[at + 1] ?? ids[at - 1];
    await this.store.removeProvider(provider.id, this.report);
    const target = this.store.providers().some(t => t.id === provider.id) ? provider.id : neighbour;
    FocusAfterDelete.later(this.injector, control, () => Object.isUndefined(target) ? null : this.rowPart(target, ".nol-teamrun-row-menu"),
      () => this.host.nativeElement.querySelector<HTMLElement>(".nol-teamrun-add"));
  }

  private focusIn(providerId: string, ...selectors: readonly string[]): void {
    selectors.map(t => this.rowPart(providerId, t)).find(t => !Object.isNull(t))?.focus();
  }

  private rowPart(providerId: string, selector: string): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(`.nol-teamrun-item[data-provider="${CSS.escape(providerId)}"] ${selector}`);
  }

  private async searchKind(kind: string): Promise<boolean> {
    const folders = await this.store.discoverProfiles(this.report, [kind], false);
    if (Object.isNull(folders)) {
      this.showFound(kind, []);
      return false;
    }
    const known = new Map(this.profiles().filter(t => t.kind === kind).map(t => [t.profileDir, t]));
    this.checkingKinds.update(t => new Set([...t, kind]));
    this.showFound(kind, folders.map(t => known.get(t.profileDir) ?? t));
    const checked = await this.store.discoverProfiles(this.report, [kind]);
    this.checkingKinds.update(t => new Set([...t].filter(u => u !== kind)));
    if (Object.isNull(checked))
      return false;
    this.showFound(kind, checked);
    return true;
  }

  private showFound(kind: string, found: readonly DiscoveredProfile[]): void {
    this.profiles.update(t => [...t.filter(u => u.kind !== kind), ...found.filter(u => u.kind === kind)]);
  }

  private foundAdds(): HTMLElement[] {
    return [...this.host.nativeElement.querySelectorAll<HTMLElement>(".nol-teamrun-add-found")];
  }

  private focusAfterAdd(profile: DiscoveredProfile, added: boolean, next: number): void {
    const adds = this.foundAdds();
    const ids = this.store.providers().filter(t => ProfileFolderPath.isSame(t.profileDir, profile.profileDir)).map(t => t.id);
    const target = !added || next < adds.length ? adds[next]
      : this.host.nativeElement.querySelector(`.nol-teamrun-item[data-provider="${ids.join()}"] .nol-teamrun-row-menu`);
    if (target instanceof HTMLElement)
      target.focus();
  }

  private headed(group: ProviderGroup, rows: readonly ProviderRow[]): ProviderListGroup {
    return new ProviderListGroup(group.kind, group.name, rows, [], this.noteOf(group.kind, group.installation), group.installation,
      this.updatedOf(group.installation), rows.some(t => t.provider.enabled) ? this.orders().get(group.kind) ?? null : null);
  }

  private noteOf(kind: string, installation: ProviderKindInstallation | null): string | null {
    if (!Object.isNull(installation) && installation.state === ProviderKindInstallState.Installing)
      return Resources.formatInstalling(installation);
    if (!Object.isNull(installation) && installation.state === ProviderKindInstallState.Installed && !Object.isNull(installation.update))
      return Resources.formatKindUpdate(installation.update, this.installsOf(installation));
    const tool = this.store.tools().get(kind);
    if (installation?.state !== ProviderKindInstallState.Installed)
      return Resources.formatVersionNote(tool?.version ?? null, tool?.updateHint ?? null);
    return Resources.formatVersionNote(installation.version ?? tool?.version ?? null, tool?.updateHint ?? this.ownUpdates());
  }

  private installsOf(installation: ProviderKindInstallation): string | null {
    if (Object.isNull(installation.installsAt) || this.ownUpdates() !== Resources.kindUpdatesItself)
      return null;
    if (this.updateChecks() === Resources.updateChecksAtStart)
      return Resources.installsLaterStart;
    const at = new Date(installation.installsAt);
    const now = new Date(this.now());
    if (at <= now)
      return Resources.installsNextCheck;
    if (at.toDateString() === now.toDateString())
      return Resources.installsToday;
    now.setDate(now.getDate() + 1);
    return at.toDateString() === now.toDateString() ? Resources.tomorrowWord : Resources.formatInstallsOn(this.times.shortDate(installation.installsAt));
  }

  private updatedOf(installation: ProviderKindInstallation | null): string | null {
    return Object.isNullOrUndefined(installation?.updatedVersion) || Object.isNullOrUndefined(installation.updatedAt) ? null
      : Resources.formatUpdatedNote(installation.updatedVersion, this.times.shortDate(installation.updatedAt));
  }

  private agoOf(at: number): string {
    return Resources.formatAgo(Math.max(0, Math.floor((this.now() - at) / Resources.minuteMilliseconds)));
  }
}
