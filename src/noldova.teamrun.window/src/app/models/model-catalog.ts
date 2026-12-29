/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChatMemberSettings, ModelNames, type ProviderContextWindows, type ProviderKind, type ProviderMode, ProviderModel, type ProviderSpeed,
  Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class ModelCatalog {
  public readonly models: readonly ProviderModel[];
  public readonly fetchedAt: number;
  public readonly failed: boolean;
  public readonly signedIn: boolean | null;
  public readonly empty: boolean;
  public readonly planName: string | null;
  public readonly awaitsTurn: boolean;
  public readonly modes: readonly ProviderMode[];
  public readonly defaultMode: string | null;
  public readonly defaultTakesListedEfforts: boolean;

  public readonly planMode: string | null;
  public readonly partial: boolean;
  private readonly names: ModelNames;

  public constructor(models: readonly ProviderModel[], fetchedAt: number, failed: boolean, signedIn: boolean | null = null, empty: boolean = false,
    planName: string | null = null, awaitsTurn: boolean = false, modes: readonly ProviderMode[] = [], defaultMode: string | null = null,
    defaultTakesListedEfforts: boolean = false, planMode: string | null = null, partial: boolean = false) {
    this.models = [...models];
    this.names = new ModelNames(this.models);
    this.fetchedAt = fetchedAt;
    this.failed = failed;
    this.signedIn = signedIn;
    this.empty = empty;
    this.planName = planName;
    this.awaitsTurn = awaitsTurn;
    this.modes = [...modes];
    this.defaultMode = defaultMode;
    this.defaultTakesListedEfforts = defaultTakesListedEfforts;
    this.planMode = planMode;
    this.partial = partial;
  }

  public get unlisted(): boolean {
    return !this.failed && !this.empty && !this.awaitsTurn && Object.isNull(this.planName) && this.fetchedAt > 0 && this.models.length === 0;
  }

  public get saysSignedOut(): boolean {
    return this.signedIn === false || (Object.isNull(this.signedIn) && this.empty);
  }

  public get knowsModels(): boolean {
    return !this.failed && !this.empty && this.fetchedAt > 0 && (this.models.length > 0 || !Object.isNull(this.planName));
  }

  public get defaultModelName(): string | null {
    return this.models.find(t => t.isDefault)?.displayName ?? null;
  }

  public get choices(): readonly ProviderModel[] {
    return this.models.filter(t => !this.isAlias(t));
  }

  public isAlias(model: ProviderModel | undefined): boolean {
    return model?.isDefault === true && !Object.isNull(model.resolvedModel) && this.models.some(t => t !== model && t.resolvedModel === model.resolvedModel);
  }

  public planNote(model: string): string | null {
    return Object.isNull(this.planName) ? null : Resources.formatPlanIncludesOnly(this.planName, model);
  }

  public modelOf(model: string | null): ProviderModel | undefined {
    return this.names.modelOf(model);
  }

  public isChosen(model: ProviderModel, chosen: string | null): boolean {
    return Object.isNull(chosen) ? model.isDefault : ProviderModel.findIn(this.models, chosen) === model;
  }

  public familyOf(model: string | null): ProviderModel | undefined {
    return this.names.familyOf(model);
  }

  public effortLevelsOf(model: string | null): readonly string[] {
    const listed = this.modelOf(model);
    return Object.isNull(model) && Object.isUndefined(listed) && this.defaultTakesListedEfforts ? this.everyEffortLevel() : listed?.effortLevels ?? [];
  }

  public defaultEffortOf(model: string | null): string | null {
    return this.modelOf(model)?.defaultEffort ?? null;
  }

  public selectedEffortOf(model: string | null): string | null {
    return this.names.selectedEffortOf(model);
  }

  public static effortNameIn(catalog: ModelCatalog | null | undefined, model: string | null, effort: string | null): string {
    return catalog?.effortName(model, effort) ?? Resources.formatEffort(effort);
  }

  public effortName(model: string | null, effort: string | null): string {
    return this.names.effortName(model, effort) ?? Resources.formatEffort(null);
  }

  public effortNote(model: string | null, effort: string): string | null {
    return this.modelOf(model)?.effortNotes[effort] ?? null;
  }

  public resolveModel(model: string | null): string | null {
    return Object.isNull(model) || !Object.isUndefined(this.modelOf(model)) ? model : null;
  }

  public exactModelOf(model: string | null): string | null {
    return ProviderModel.exactIdIn(this.models, model);
  }

  public speedsOf(model: string | null): readonly ProviderSpeed[] {
    return this.modelOf(model)?.speeds ?? [];
  }

  public defaultSpeedOf(model: string | null): string | null {
    return this.modelOf(model)?.defaultSpeed ?? null;
  }

  public resolveSpeed(model: string | null, speed: string | null): string | null {
    return this.modelOf(model)?.speeds.some(t => t.id === speed) === true ? speed : null;
  }

  public windowsOf(model: string | null): ProviderContextWindows | null {
    return this.modelOf(model)?.contextWindows ?? null;
  }

  public resolveWindow(model: string | null, tokens: number | null): number | null {
    return !Object.isNull(tokens) && this.windowsOf(model)?.allows(tokens) === true ? tokens : null;
  }

  public modeOf(mode: string | null): ProviderMode | undefined {
    return this.modes.find(t => t.id === (mode ?? this.defaultMode));
  }

  public resolveMode(mode: string | null): string | null {
    return this.modes.some(t => t.id === mode) ? mode : null;
  }

  public keptMode(mode: string | null, kind: ProviderKind | undefined): string | null {
    return kind?.learnsModes === true ? mode : this.resolveMode(mode);
  }

  public resolveEffort(model: string | null, effort: string | null): string | null {
    return !Object.isNull(effort) && this.effortLevelsOf(model).includes(effort) ? effort : null;
  }

  public chatChoiceOf(teammate: Teammate, chosen: ChatMemberSettings): ChatMemberSettings {
    const model = this.modelOf(chosen.model ?? teammate.model);
    if (!Object.isNull(chosen.providerId) || Object.isUndefined(model))
      return chosen;
    const { effort, speed } = teammate;
    const lacksEffort = !Object.isNull(effort) && !Object.isNull(model.effortLevels) && !model.effortLevels.includes(effort);
    const lacksSpeed = !Object.isNull(speed) && !model.speeds.some(t => t.id === speed);
    return new ChatMemberSettings(chosen.model, chosen.effort, chosen.speed, chosen.providerId,
      chosen.usesDefaultEffort || lacksEffort && Object.isNull(chosen.effort), chosen.usesDefaultSpeed || lacksSpeed && Object.isNull(chosen.speed));
  }

  public offeredOf(settings: ChatMemberSettings): ChatMemberSettings | null {
    const model = ProviderModel.findIn(this.models, settings.model);
    if (!this.knowsModels || this.partial || this.models.length === 0 || (Object.isUndefined(model) && Object.isNull(settings.model)))
      return settings;
    if (Object.isUndefined(model) || (!Object.isNull(settings.effort) && model.effortLevels?.includes(settings.effort) === false))
      return null;
    const speed = model.speeds.some(t => t.id === settings.speed) ? settings.speed : null;
    return new ChatMemberSettings(this.exactModelOf(settings.model), settings.effort, speed, settings.providerId, settings.usesDefaultEffort,
      settings.usesDefaultSpeed);
  }

  private everyEffortLevel(): readonly string[] {
    const levels = [...new Set(this.models.flatMap(t => t.effortLevels ?? []))];
    return levels.sort((a, b) => ModelCatalog.effortRank(a) - ModelCatalog.effortRank(b));
  }

  private static effortRank(level: string): number {
    const rank = ProtocolResources.effortLevelOrder.indexOf(level);
    return rank < 0 ? ProtocolResources.effortLevelOrder.length : rank;
  }
}
