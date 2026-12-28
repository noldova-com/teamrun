/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component, DestroyRef, ElementRef, Injector, type InputSignal, type ModelSignal, type Signal, type WritableSignal, afterNextRender, computed, effect, inject, input, model,
  signal, untracked
} from "@angular/core";

import "@noldova/context.core";
import { NameOrder, type Provider, type ProviderKind, ProviderModel, TeammateFallback } from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonVariant,
  CheckboxComponent,
  ConfigurationTableActionDirective,
  ConfigurationTableComponent,
  ConfigurationTableDirective,
  ConfigurationTableFillDirective,
  ConfigurationTableRowActionsComponent,
  FieldMessageComponent,
  IconButtonComponent,
  SelectComponent,
  SelectGroup,
  SelectOption,
  SwitchComponent,
  TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { CatalogReads } from "../../models/catalog-reads";
import { ModelCatalog } from "../../models/model-catalog";
import { ProviderChoice } from "../../models/provider-choice";
import type { ChatStoreService } from "../../services/chat-store.service";

@Component({
  selector: "nol-teamrun-sustain-settings",
  imports: [ButtonComponent, CheckboxComponent, ConfigurationTableActionDirective, ConfigurationTableComponent, ConfigurationTableDirective,
    ConfigurationTableFillDirective, ConfigurationTableRowActionsComponent, FieldMessageComponent, IconButtonComponent, SelectComponent, SwitchComponent,
    TooltipDirective],
  templateUrl: "./sustain-settings.component.html",
  styleUrls: ["../settings-dialog.css", "./sustain-settings.component.css"]
})
export class SustainSettingsComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;

  public readonly store: InputSignal<ChatStoreService> = input.required<ChatStoreService>();
  public readonly providerId: InputSignal<string> = input.required<string>();
  public readonly model: InputSignal<string | null> = input.required<string | null>();
  public readonly effort: InputSignal<string | null> = input.required<string | null>();
  public readonly worksOn: InputSignal<TeammateFallback | null> = input<TeammateFallback | null>(null);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly refusal: InputSignal<string | null> = input<string | null>(null);
  public readonly sustain: ModelSignal<boolean> = model(false);
  public readonly fallbacks: ModelSignal<readonly TeammateFallback[]> = model<readonly TeammateFallback[]>([]);
  public readonly resetsSoonestFirst: ModelSignal<boolean> = model(true);
  public readonly origins: ModelSignal<ReadonlyMap<TeammateFallback, TeammateFallback>> = model<ReadonlyMap<TeammateFallback, TeammateFallback>>(new Map());

  protected readonly headingId: string = "nol-teamrun-sustain-heading";
  protected readonly reasonId: string = Resources.sustainReasonId;
  protected readonly added: WritableSignal<ReadonlySet<TeammateFallback>> = signal(new Set<TeammateFallback>());
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector: Injector = inject(Injector);
  private readonly catalogReads: CatalogReads = new CatalogReads();
  private readonly catalogs: WritableSignal<ReadonlyMap<string, ModelCatalog>> = signal(new Map<string, ModelCatalog>());

  private readonly providers: Signal<ReadonlyMap<string, Provider>> = computed(() => new Map(this.store().providers().map(t => [t.id, t])));
  private readonly kinds: Signal<ReadonlyMap<string, ProviderKind>> = computed(() => {
    const kinds = this.store().kinds();
    return new Map(this.store().providers().flatMap(t => kinds.filter(u => u.id === t.kind).map(u => [t.id, u] as const)));
  });
  protected readonly inUse: Signal<number> = computed(() => {
    const worksOn = this.worksOn();
    if (Object.isNull(worksOn))
      return -1;
    const entries = this.fallbacks().map(t => this.origins().get(t) ?? t);
    const listed = entries.findIndex(t => t.equals(worksOn));
    const isOnce = worksOn.providerId !== this.providerId() && entries.filter(t => t.providerId === worksOn.providerId).length === 1;
    return listed < 0 && isOnce ? entries.findIndex(t => t.providerId === worksOn.providerId) : listed;
  });
  protected readonly isOwnInUse: Signal<boolean> = computed(() => this.inUse() < 0 && this.worksOn()?.providerId === this.providerId());
  protected readonly unavailable: Signal<string | null> = computed(() => {
    const kind = this.kinds().get(this.providerId());
    const provider = this.providers().get(this.providerId());
    if (!Object.isUndefined(provider) && !Object.isNull(provider.serverAddress))
      return Resources.formatSustainUnavailable(provider.label);
    return Object.isUndefined(kind) || kind.reportsLimits ? null : Resources.formatSustainUnavailable(kind.displayName);
  });
  protected readonly listedProviders: Signal<readonly Provider[]> = computed(() => {
    const reading = new Set([...this.kinds()].filter(([, kind]) => kind.reportsLimits).map(([id]) => id));
    return NameOrder.sort([...this.providers().values()].filter(t => reading.has(t.id) && Object.isNull(t.serverAddress)), t => this.providerLabel(t.id));
  });
  protected readonly nextEntry: Signal<readonly TeammateFallback[]> = computed(() => {
    const entries = [new TeammateFallback(this.providerId(), this.model(), this.effort()), ...this.fallbacks()];
    const listed = this.listedProviders();
    return [...listed.filter(t => t.id !== this.providerId()), ...listed.filter(t => t.id === this.providerId())]
      .flatMap(t => [null, ...(this.catalogs().get(t.id)?.choices ?? []).map(u => u.id)].map(u => new TeammateFallback(t.id, u)))
      .filter(t => !entries.some(u => u.providerId === t.providerId && this.modelOf(u) === this.modelOf(t))).slice(0, 1);
  });
  protected readonly canAdd: Signal<boolean> = computed(() => this.nextEntry().length > 0);
  protected readonly unreadKinds: Signal<readonly SelectGroup[]> = computed(() => {
    const kinds = this.store().kinds().filter(t => !t.reportsLimits);
    return kinds.length === 0 ? [] : [new SelectGroup(Resources.sustainUnreadKindsGroup, kinds.map(t => new SelectOption(t.id, t.displayName, null, true)))];
  });
  protected readonly ownProvider: Signal<string> = computed(() => this.providerLabel(this.providerId()));
  protected readonly ownModel: Signal<string> = computed(() => {
    const chosen = this.model();
    return Object.isNull(chosen) ? this.defaultModelOf(this.providerId()) : this.catalogs().get(this.providerId())?.modelOf(chosen)?.displayName ?? ProviderModel.nameOf(chosen);
  });
  protected readonly ownEffort: Signal<string> = computed(() => ModelCatalog.effortNameIn(this.catalogs().get(this.providerId()), this.model(), this.effort()));

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.catalogReads.release());
    effect(() => {
      const wanted = [...new Set([this.providerId(), ...this.fallbacks().map(t => t.providerId)])];
      untracked(() => wanted.forEach(t => this.loadCatalog(t)));
    });
  }

  protected toggleSustain(): void {
    if (!this.disabled() && Object.isNull(this.unavailable()))
      this.sustain.set(!this.sustain());
  }

  protected canChange(entry: TeammateFallback): boolean {
    return this.listedProviders().some(t => t.id === entry.providerId);
  }

  protected providerOptions(entry: TeammateFallback): readonly (SelectOption | SelectGroup)[] {
    return [...this.listedOptions(entry), ...this.unreadKinds()];
  }

  protected listedOptions(entry: TeammateFallback): readonly SelectOption[] {
    const listed = this.listedProviders().map(t => new SelectOption(t.id, this.providerLabel(t.id)));
    return listed.some(t => t.value === entry.providerId) ? listed : [new SelectOption(entry.providerId, Resources.unavailableTeammateLabel), ...listed];
  }

  protected modelOptions(entry: TeammateFallback): readonly SelectOption[] {
    const listed = (this.catalogs().get(entry.providerId)?.choices ?? []).map(t => new SelectOption(t.id, t.displayName));
    const unlisted = Object.isNull(entry.model) || listed.some(t => t.value === entry.model) ? [] : [new SelectOption(entry.model, Resources.formatUnlistedModel(entry.model))];
    return [new SelectOption(String.empty, this.defaultModelOf(entry.providerId)), ...unlisted, ...listed];
  }

  protected effortOptions(entry: TeammateFallback): readonly SelectOption[] {
    const catalog = this.catalogs().get(entry.providerId);
    const levels = catalog?.effortLevelsOf(entry.model) ?? [];
    const unlisted = Object.isNull(entry.effort) || levels.includes(entry.effort) ? []
      : [new SelectOption(entry.effort, Resources.formatUnlisted(ModelCatalog.effortNameIn(catalog, entry.model, entry.effort)))];
    return [new SelectOption(String.empty, Resources.modelDefaultEffort), ...unlisted,
      ...levels.map(t => new SelectOption(t, ModelCatalog.effortNameIn(catalog, entry.model, t)))];
  }

  protected wayOf(index: number): string {
    const chain = [this.providerId(), ...this.fallbacks().map(t => t.providerId)];
    const [from, to] = chain.slice(index, index + 2).map(t => this.kinds().get(t));
    if (Object.isUndefined(to) || to !== from || !to.carriesSessions)
      return Resources.sustainNewSessionWay;
    return to.sessionsChecked ? Resources.sustainSameSessionWay : Resources.sustainSameSessionUncheckedWay;
  }

  protected titleOf(options: readonly SelectOption[], value: string): string {
    return options.filter(t => t.value === value).map(t => t.title).join(String.empty);
  }

  protected entryLabel(index: number, entry: TeammateFallback): string {
    return Resources.formatSustainEntry(index + 2, this.providerLabel(entry.providerId));
  }

  protected add(): void {
    const entries = this.nextEntry();
    this.added.set(new Set([...this.added(), ...entries]));
    this.fallbacks.set([...this.fallbacks(), ...entries]);
  }

  protected changeProvider(index: number, providerId: string): void {
    this.replace(index, entry => entry.providerId === providerId ? entry : new TeammateFallback(providerId));
  }

  protected changeModel(index: number, value: string): void {
    const chosen = value.length === 0 ? null : value;
    this.replace(index, entry => entry.model === chosen ? entry : new TeammateFallback(entry.providerId, chosen));
  }

  protected changeEffort(index: number, value: string): void {
    this.replace(index, entry => new TeammateFallback(entry.providerId, entry.model, value.length === 0 ? null : value));
  }

  protected move(index: number, by: number): void {
    const entries = this.fallbacks();
    this.fallbacks.set(entries.toSpliced(index, 1).toSpliced(index + by, 0, ...entries.slice(index, index + 1)));
    const moved = index + by;
    const up = by < 0 ? moved > 0 : moved === entries.length - 1;
    afterNextRender(() => this.host.querySelectorAll<HTMLElement>(up ? Resources.fallbackUpSelector : Resources.fallbackDownSelector).item(moved).focus(),
      { injector: this.injector });
  }

  protected remove(index: number): void {
    this.fallbacks.set(this.fallbacks().toSpliced(index, 1));
  }

  private replace(index: number, change: (entry: TeammateFallback) => TeammateFallback): void {
    const before = this.fallbacks();
    const entries = before.map((t, i) => i === index ? change(t) : t);
    if (before.slice(index, index + 1).some(t => this.added().has(t)))
      this.added.set(new Set([...this.added(), ...entries.slice(index, index + 1)]));
    this.show(entries);
  }

  private loadCatalog(providerId: string): void {
    const provider = this.providers().get(providerId);
    if (Object.isUndefined(provider) || !provider.enabled || this.catalogs().has(providerId))
      return;
    const read = this.store().modelCatalogs.load(provider.kind, provider.id);
    this.catalogReads.follow(providerId, read, t => this.applyCatalog(providerId, t));
  }

  private applyCatalog(providerId: string, catalog: ModelCatalog): void {
    this.catalogs.set(new Map([...this.catalogs(), [providerId, catalog]]));
    const isMoving = (entry: TeammateFallback): boolean => entry.providerId === providerId && catalog.exactModelOf(entry.model) !== entry.model;
    if (this.fallbacks().some(isMoving))
      this.show(this.fallbacks().map(t => isMoving(t) ? new TeammateFallback(providerId, catalog.exactModelOf(t.model), t.effort) : t));
  }

  private show(entries: readonly TeammateFallback[]): void {
    const worksOn = this.worksOn();
    const inUse = this.inUse();
    const origins = new Map(this.origins());
    for (const [index, before] of this.fallbacks().entries()) {
      const entry = entries[index];
      if (!Object.isUndefined(entry) && entry !== before && !this.added().has(before))
        origins.set(entry, origins.get(before) ?? (index === inUse && !Object.isNull(worksOn) ? worksOn : before));
    }
    this.origins.set(origins);
    this.fallbacks.set(entries);
  }

  private providerLabel(providerId: string): string {
    const provider = this.providers().get(providerId);
    return Object.isUndefined(provider) ? Resources.unavailableTeammateLabel : ProviderChoice.ofProvider(provider, this.store().kinds()).fullLabel;
  }

  private modelOf(entry: TeammateFallback): string | null {
    return entry.model ?? this.catalogs().get(entry.providerId)?.modelOf(null)?.id ?? null;
  }

  private defaultModelOf(providerId: string): string {
    return this.kinds().get(providerId)?.defaultModelName ?? Resources.formatDefaultModel(this.catalogs().get(providerId)?.defaultModelName ?? null);
  }
}
