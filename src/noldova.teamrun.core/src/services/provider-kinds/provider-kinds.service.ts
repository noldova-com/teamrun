/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import {
  ErrorCode,
  Event,
  EventName,
  ModelListSource,
  type PlanUsage,
  PlanUsageParams,
  type Provider,
  type ProviderKind,
  type ProviderKindInstallParams,
  type ProviderKindParams,
  ProviderKindInstallation,
  ProviderKindInstallState,
  ProviderListModelsParams,
  ProviderModel,
  type ProviderModelList,
  type ProviderTool,
  UsageResetAnswer,
  type UsageResetParams
} from "@noldova/teamrun.protocol";

import { ProviderUpdateOutcome } from "../../enums/provider-update-outcome.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { IProviderKindInstallation } from "../../interfaces/i-provider-kind-installation.js";
import { ProviderKindVersions } from "../../models/provider-kind-versions.js";
import type { IProviderKindsService } from "../../interfaces/i-provider-kinds.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { IToolUpdateChecks } from "../../interfaces/i-tool-update-checks.js";
import type { IUnaskedUpdate } from "../../interfaces/i-unasked-update.js";
import { CheckedKind } from "../../models/checked-kind.js";
import { InstalledKind } from "../../models/installed-kind.js";
import { ProviderKindInstallRun } from "../../models/provider-kind-install-run.js";
import type { ProviderUpdateRecord } from "../../models/provider-update-record.js";
import { ProviderKindsRead } from "../../models/provider-kinds-read.js";
import { Resources } from "../../resources.js";
import { ModelListWaits } from "./model-list-waits.js";
import { PlanUsageService } from "./plan-usage.service.js";
import type { ProviderKindRegistry } from "./provider-kind-registry.js";
import { UsageResetAttempt } from "./usage-reset-attempt.js";

export class ProviderKindsService implements IProviderKindsService {
  private readonly registry: ProviderKindRegistry;
  private readonly providers: IProvidersService;
  private readonly events: IEventSink;
  private readonly planUsage: IPlanUsageService;
  private readonly teammates: ITeammatesService | null;
  private readonly log: ILog | null;
  private readonly updateChecks: IToolUpdateChecks;
  private readonly installs: Map<string, ProviderKindInstallRun> = new Map();
  private readonly failures: Map<string, string> = new Map();
  private readonly versions: Map<string, ProviderKindVersions> = new Map();
  private readonly reads: Map<string, ProviderKindsRead> = new Map();
  private readonly resetAttempts: Map<string, UsageResetAttempt> = new Map();
  private readonly resetUses: Map<string, Promise<UsageResetAnswer>> = new Map();
  private readonly catalogs: Map<string, ProviderModelList> = new Map();
  private readonly listWaits: ModelListWaits;
  private readonly keepSetting: ((providerId: string, list: ProviderModelList) => void) | null;
  private readonly lastUpdates: Map<string, ProviderUpdateRecord> = new Map();
  private readonly checkListeners: ((checked: CheckedKind) => void)[] = [];
  private readonly updateListeners: ((kind: string, version: string) => void)[] = [];
  private readonly cancelListeners: ((kind: string, version: string) => void)[] = [];
  private listed: boolean = false;

  public constructor(registry: ProviderKindRegistry, providers: IProvidersService, events: IEventSink, updateChecks: IToolUpdateChecks,
    planUsage: IPlanUsageService = new PlanUsageService(events), teammates: ITeammatesService | null = null, log: ILog | null = null,
    keepSetting: ((providerId: string, list: ProviderModelList) => void) | null = null, listWaits: ModelListWaits = new ModelListWaits(events)) {
    this.registry = registry;
    this.providers = providers;
    this.events = events;
    this.updateChecks = updateChecks;
    this.planUsage = planUsage;
    this.teammates = teammates;
    this.log = log;
    this.keepSetting = keepSetting;
    this.listWaits = listWaits;
    updateChecks.onAllowed(() => this.checkListed());
    planUsage.readWith((kind, providerId) => this.readPlanUsageAsync(new PlanUsageParams(kind, providerId)));
    providers.onAccountChanged(t => planUsage.forgetAccount(t.kind, t.id));
    registry.onDescriptorChanged(() => this.events.publish(new Event(EventName.ProviderKindsChanged, null)));
  }

  public list(): readonly ProviderKind[] {
    return this.registry.all().map(t => t.descriptor.withNamesChats(!Object.isUndefined(t.askIsolated)));
  }

  public async listAsync(refresh: boolean): Promise<readonly ProviderKind[]> {
    const refreshes = this.registry.all().map(t => this.refreshDescriptorAsync(t, refresh));
    if (refresh)
      await Promise.all(refreshes);
    return this.list();
  }

  public async listModelsAsync(params: ProviderListModelsParams): Promise<readonly string[]> {
    return (await this.modelCatalogAsync(params)).models.map(t => t.id);
  }

  public async modelCatalogAsync(params: ProviderListModelsParams): Promise<ProviderModelList> {
    const adapter = this.registry.get(params.kind);
    const provider = await this.resolveProviderAsync(params.kind, params.providerId);
    if (provider?.enabled === false)
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatProviderDisabled(provider.label), [provider.id]);
    const wait = Object.isNull(provider) ? null : this.listWaits.waitOf(new ModelListSource(provider.id, params.workingDirectory));
    const list = await this.registry.catalogAsync(adapter, provider, () => adapter.listModels(provider, params.refresh, params.workingDirectory, wait));
    if (!Object.isNull(provider) && !list.partial && Object.isNull(params.workingDirectory)) {
      this.catalogs.set(provider.id, list);
      await this.keepExactModelsAsync(provider.id, list);
      await this.teammates?.clearUnlistedAsync(provider.id, list);
    }
    const planMode = adapter.planMode ?? null;
    return !Object.isNull(planMode) && list.modes.some(t => t.id === planMode) ? list.withPlanMode(planMode) : list;
  }

  public listModelListWaits(): readonly ModelListSource[] {
    return this.listWaits.list();
  }

  public knownModelsOf(providerId: string | null): readonly ProviderModel[] {
    return Object.isNull(providerId) ? [] : this.catalogs.get(providerId)?.models ?? [];
  }

  public async exactModelAsync(providerId: string, model: string | null): Promise<string | null> {
    const provider = Object.isNull(model) ? null : await this.providers.findAsync(providerId);
    if (Object.isNull(model) || Object.isNull(provider) || !provider.enabled || !this.registry.has(provider.kind))
      return model;
    const isListed = this.catalogs.get(providerId)?.models.some(t => t.id === model) === true;
    if (isListed && this.registry.get(provider.kind).isMovingModel?.(provider, model) !== true)
      return model;
    const list = await this.modelCatalogAsync(new ProviderListModelsParams(provider.kind, provider.id)).catch(() => null);
    return Object.isNull(list) || list.partial ? model : ProviderModel.exactIdIn(list.models, model);
  }

  public listInstallations(): Promise<readonly ProviderKindInstallation[]> {
    const installed = this.installed();
    this.listed = true;
    const checksLatest = this.updateChecks.takeCheck();
    for (const entry of installed)
      void this.readVersions(entry.kind, entry.installation, checksLatest, checksLatest);
    return Promise.resolve(installed.map(t => this.describe(t.kind, t.installation)));
  }

  public async checkInstallationsAsync(): Promise<readonly ProviderKindInstallation[]> {
    const installed = this.installed();
    await Promise.all(installed.map(t => this.readVersions(t.kind, t.installation, true, false)));
    return installed.map(t => this.describe(t.kind, t.installation));
  }

  public async checkUnaskedAsync(): Promise<void> {
    if (this.updateChecks.takeCheck())
      await Promise.all(this.installed().map(t => this.readVersions(t.kind, t.installation, true, true)));
  }

  public onChecked(listener: (checked: CheckedKind) => void): void {
    this.checkListeners.push(listener);
  }

  public onUpdated(listener: (kind: string, version: string) => void): void {
    this.updateListeners.push(listener);
  }

  public onCancelled(listener: (kind: string, version: string) => void): void {
    this.cancelListeners.push(listener);
  }

  public noteUpdated(record: ProviderUpdateRecord): void {
    const before = this.installsAt(record.kind);
    this.lastUpdates.set(record.kind, record);
    if (this.installsAt(record.kind) !== before)
      this.publish(record.kind, this.requireInstallation(record.kind));
  }

  public async updateAsync(kind: string, version: string, unasked: IUnaskedUpdate): Promise<ProviderUpdateOutcome> {
    if (this.installs.has(kind))
      return ProviderUpdateOutcome.Superseded;
    const run = new ProviderKindInstallRun(version, unasked);
    await this.begin(kind, this.requireInstallation(kind), run);
    return run.outcome;
  }

  public dropUnasked(): void {
    for (const run of this.installs.values())
      run.drop();
  }

  public listTools(): Promise<readonly ProviderTool[]> {
    return Promise.all(this.registry.tools().map(t => t.check()));
  }

  public install(params: ProviderKindInstallParams): Promise<ProviderKindInstallation> {
    const installation = this.requireInstallation(params.kind);
    const running = this.installs.get(params.kind);
    if (!Object.isNullOrUndefined(running?.done))
      return this.joinAsync(params, running, running.done);
    const current = this.describe(params.kind, installation);
    if (current.state === ProviderKindInstallState.Installed && (Object.isNull(params.version) ? Object.isNull(current.update) : current.version === params.version))
      return Promise.resolve(current);
    if (current.state === ProviderKindInstallState.Unavailable && !Object.isNull(current.reason))
      throw new ServiceException(ErrorCode.Unavailable, current.reason, [params.kind]);
    if (!Object.isNull(params.version))
      return this.installOfferedAsync(params.kind, installation, params.version);
    return Object.isNull(current.update) ? this.begin(params.kind, installation, new ProviderKindInstallRun())
      : this.installWantedAsync(params.kind, installation, current.update);
  }

  public isInstalling(kind: string): boolean {
    return this.installs.has(kind);
  }

  public cancelInstall(params: ProviderKindParams): void {
    this.requireInstallation(params.kind);
    const run = this.installs.get(params.kind);
    if (run?.cancellable === true)
      run.controller.abort();
  }

  public async readPlanUsageAsync(params: PlanUsageParams): Promise<PlanUsage | null> {
    const adapter = this.registry.get(params.kind);
    const readAt = new Date().toISOString();
    const account = this.planUsage.accountOf(params.providerId);
    const provider = await this.resolveProviderAsync(params.kind, params.providerId);
    if (provider?.enabled === false)
      return null;
    const read = await this.registry.usingAsync(adapter, async () => await adapter.readPlanUsage?.(provider) ?? null);
    return Object.isNull(read) || this.planUsage.accountOf(params.providerId) !== account ? null
      : this.planUsage.record(params.kind, params.providerId, read.windows, readAt, read.plan, read.resets);
  }

  public async useUsageResetAsync(params: UsageResetParams): Promise<UsageResetAnswer> {
    const adapter = this.registry.get(params.kind);
    const provider = await this.resolveProviderAsync(params.kind, params.providerId);
    const use = adapter.useUsageResetAsync?.bind(adapter);
    if (Object.isNull(provider) || Object.isUndefined(use))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatNoUsageResets(adapter.descriptor.displayName), [params.kind]);
    if (!provider.enabled)
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatProviderDisabled(provider.label), [provider.id]);
    const running = this.resetUses.get(provider.id);
    if (!Object.isUndefined(running))
      return running;
    const done = this.useResetAsync(params, provider, t => this.registry.usingAsync(adapter, () => use(provider, t.resetId, t.key)))
      .finally(() => this.resetUses.delete(provider.id));
    this.resetUses.set(provider.id, done);
    return done;
  }

  private async useResetAsync(params: UsageResetParams, provider: Provider,
    ask: (attempt: UsageResetAttempt) => Promise<UsageResetAnswer>): Promise<UsageResetAnswer> {
    const lost = this.resetAttempts.get(provider.id);
    const isOther = !Object.isUndefined(lost) && lost.resetId !== params.resetId;
    const known = isOther ? await this.findLostResetAsync(params, provider, lost) : null;
    if (known === UsageResetAnswer.Unclear)
      return known;
    const attempt = Object.isUndefined(lost) || isOther ? new UsageResetAttempt(params.resetId, this.findResetExpiry(params)) : lost;
    if (Object.isNull(known))
      this.resetAttempts.set(provider.id, attempt);
    const answer = known ?? await this.askResetAsync(params, provider, attempt, ask);
    this.resetAttempts.delete(provider.id);
    if (answer === UsageResetAnswer.Used || answer === UsageResetAnswer.AlreadyUsed)
      await this.planUsage.forgetLimitAsync(provider.id);
    await this.readPlanUsageAsync(params).catch(() => null);
    return answer;
  }

  private findResetExpiry(params: UsageResetParams): number | null {
    return this.planUsage.list().filter(t => t.kind === params.kind && t.providerId === params.providerId)
      .flatMap(t => t.resets?.known ?? []).find(t => t.id === params.resetId)?.expiry ?? null;
  }

  private async findLostResetAsync(params: UsageResetParams, provider: Provider, lost: UsageResetAttempt): Promise<UsageResetAnswer | null> {
    const usage = await this.readPlanUsageAsync(params).catch(() => null);
    const left = usage?.resets?.known ?? [];
    const isNamed = !Object.isNull(lost.resetId);
    if (isNamed && left.some(t => t.id === lost.resetId))
      return null;
    if (isNamed && !lost.mayHaveEnded && !Object.isNull(usage) && left.length === (usage.resets?.available ?? 0))
      return UsageResetAnswer.AlreadyUsed;
    if (!isNamed || Object.isNull(params.resetId) || left.length > 0)
      this.resetAttempts.delete(provider.id);
    return UsageResetAnswer.Unclear;
  }

  private async askResetAsync(params: UsageResetParams, provider: Provider, attempt: UsageResetAttempt,
    ask: (attempt: UsageResetAttempt) => Promise<UsageResetAnswer>): Promise<UsageResetAnswer> {
    try {
      return await ask(attempt);
    }
    catch (error) {
      this.logUnansweredReset(params.kind, Resources.messageOf(error));
    }
    try {
      const answer = await ask(attempt);
      return answer === UsageResetAnswer.AlreadyUsed ? UsageResetAnswer.Used : answer;
    }
    catch (error) {
      const reason = Resources.messageOf(error);
      this.logUnansweredReset(params.kind, reason);
      await this.readPlanUsageAsync(params).catch(() => null);
      throw new ServiceException(ErrorCode.ProviderError, reason, [provider.id]);
    }
  }

  private logUnansweredReset(kind: string, reason: string): void {
    this.log?.write(Resources.formatUsageResetUnanswered(this.registry.get(kind).descriptor.displayName, reason));
  }

  private begin(kind: string, installation: IProviderKindInstallation, run: ProviderKindInstallRun): Promise<ProviderKindInstallation> {
    this.installs.set(kind, run);
    this.reads.delete(kind);
    const done = this.run(kind, installation, run);
    run.done = done;
    this.publish(kind, installation);
    return done;
  }

  private async installOfferedAsync(kind: string, installation: IProviderKindInstallation, version: string): Promise<ProviderKindInstallation> {
    if (!installation.isInstalled || (this.versions.get(kind)?.update !== version && this.lastUpdates.get(kind)?.offeredVersion !== version))
      throw new ServiceException(ErrorCode.Conflict, this.formatNotOffered(kind, version), [kind]);
    return await this.installWantedAsync(kind, installation, version);
  }

  private async installWantedAsync(kind: string, installation: IProviderKindInstallation, version: string): Promise<ProviderKindInstallation> {
    const run = new ProviderKindInstallRun(version);
    return await this.installedByAsync(kind, run, this.begin(kind, installation, run));
  }

  private async joinAsync({ kind, version }: ProviderKindInstallParams, run: ProviderKindInstallRun, done: Promise<ProviderKindInstallation>): Promise<ProviderKindInstallation> {
    if (!Object.isNull(version) && version !== run.wanted)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatOtherVersionInstalling(this.registry.get(kind).descriptor.displayName, version), [kind]);
    return await this.installedByAsync(kind, run, done);
  }

  private async installedByAsync(kind: string, run: ProviderKindInstallRun, done: Promise<ProviderKindInstallation>): Promise<ProviderKindInstallation> {
    const installed = await done;
    if (run.outcome === ProviderUpdateOutcome.Superseded)
      throw new ServiceException(ErrorCode.Conflict, run.refusal, [kind]);
    return installed;
  }

  private async run(kind: string, installation: IProviderKindInstallation, run: ProviderKindInstallRun): Promise<ProviderKindInstallation> {
    const before = this.versions.get(kind) ?? ProviderKindVersions.unknown;
    const update = installation.isInstalled ? run.wanted ?? before.update : null;
    let hold: Disposable | null = null;
    let work: Disposable | null = null;
    try {
      if (installation.updatesWhenUnused === true || installation.replacesFilesInPlace === true)
        hold = await this.holdAsync(kind, installation, run);
      if (Object.isNull(run.wanted) || await this.mayInstallAsync(kind, installation, run, run.wanted)) {
        work = run.unasked?.beginWork() ?? null;
        await this.installAsync(kind, installation, run);
        this.failures.delete(kind);
        this.versions.set(kind, new ProviderKindVersions(before.installed, null));
      }
    }
    catch (error) {
      if (!run.controller.signal.aborted && run.outcome !== ProviderUpdateOutcome.Superseded) {
        const reason = Resources.messageOf(error) || Resources.installFailed;
        this.failures.set(kind, reason);
        throw new ServiceException(ErrorCode.Unavailable, reason, [kind]);
      }
    }
    finally {
      work?.[Symbol.dispose]();
      hold?.[Symbol.dispose]();
      this.installs.delete(kind);
      if (!Object.isNull(update) && run.outcome === ProviderUpdateOutcome.Updated)
        ProviderKindsService.tell(this.updateListeners, kind, run.installed ?? update);
      if (!Object.isNull(update) && run.outcome === ProviderUpdateOutcome.Cancelled && run.controller.signal.aborted)
        ProviderKindsService.tell(this.cancelListeners, kind, update);
      this.publish(kind, installation);
      const isUnasked = run.looksAgain && this.updateChecks.takeCheck();
      void this.readVersions(kind, installation, isUnasked || (run.looksAgain && run.outcome === ProviderUpdateOutcome.Superseded), isUnasked);
    }
    return this.describe(kind, installation);
  }

  private async mayInstallAsync(kind: string, installation: IProviderKindInstallation, run: ProviderKindInstallRun, wanted: string): Promise<boolean> {
    const versions = await installation.readVersions(true);
    if (run.controller.signal.aborted)
      return false;
    if (run.unasked?.isWanted === false)
      run.drop();
    else if (!installation.isInstalled || versions.update !== wanted)
      run.supersede(Object.isNull(versions.latest) ? this.formatNotChecked(kind, wanted) : this.formatNotOffered(kind, wanted), true);
    return run.outcome === ProviderUpdateOutcome.Cancelled;
  }

  private async installAsync(kind: string, installation: IProviderKindInstallation, run: ProviderKindInstallRun): Promise<void> {
    const adapter = this.registry.get(kind);
    const replacesFiles = installation.replacesFilesInPlace === true;
    if (installation.updatesWhenUnused === true || replacesFiles)
      await this.retireAsync(adapter, replacesFiles);
    await installation.install((received, total) => {
      const shown = ProviderKindsService.percent(run.received, run.total);
      run.received = received;
      run.total = total;
      if (ProviderKindsService.percent(received, total) !== shown)
        this.publish(kind, installation);
    }, run.controller.signal, () => {
      run.cancellable = false;
      this.publish(kind, installation);
    }, (version, isWithdrawn = false) => {
      if (!Object.isNull(run.wanted) && (version !== run.wanted || isWithdrawn)) {
        run.supersede(this.formatNotOffered(kind, run.wanted), false);
        throw new ServiceException(ErrorCode.Conflict, run.refusal, [kind]);
      }
      run.installed = version;
    });
    run.outcome = ProviderUpdateOutcome.Updated;
    run.looksAgain = true;
    await this.retireAsync(adapter, replacesFiles);
  }

  private formatNotOffered(kind: string, version: string): string {
    return Resources.formatVersionNotOffered(this.registry.get(kind).descriptor.displayName, version);
  }

  private formatNotChecked(kind: string, version: string): string {
    return Resources.formatVersionNotChecked(this.registry.get(kind).descriptor.displayName, version);
  }

  private async retireAsync(adapter: IProviderAdapter, replacesFiles: boolean): Promise<void> {
    try {
      await adapter.retireProgramsAsync?.(replacesFiles);
    }
    catch (error) {
      this.log?.write(Resources.formatProgramsNotClosed(adapter.descriptor.id, Resources.formatFailureKind(error)));
    }
  }

  private static tell(listeners: readonly ((kind: string, version: string) => void)[], kind: string, version: string): void {
    for (const listener of listeners)
      listener(kind, version);
  }

  private async holdAsync(kind: string, installation: IProviderKindInstallation, run: ProviderKindInstallRun): Promise<Disposable> {
    if (installation.updatesWhenUnused !== true)
      return this.registry.uses.hold(kind);
    if (this.registry.uses.isUsed(kind)) {
      run.waits = true;
      this.publish(kind, installation);
    }
    try {
      return await this.registry.uses.holdWhenIdleAsync(kind, run.controller.signal);
    }
    finally {
      run.waits = false;
      this.publish(kind, installation);
    }
  }

  private async keepExactModelsAsync(providerId: string, list: ProviderModelList): Promise<void> {
    this.keepSetting?.(providerId, list);
    if (await this.teammates?.keepExactModelsAsync(providerId, list) === true)
      this.events.publish(new Event(EventName.StateInvalidated, null));
  }

  private async refreshDescriptorAsync(adapter: IProviderAdapter, fresh: boolean): Promise<void> {
    const kind = adapter.descriptor.id;
    try {
      await this.registry.refreshDescriptorAsync(adapter, fresh);
    }
    catch (error) {
      this.log?.write(Resources.formatDescriptorNotRefreshed(kind, error instanceof Error ? error.name : typeof error));
    }
  }

  private installed(): readonly InstalledKind[] {
    return this.registry.all().flatMap(t => Object.isNullOrUndefined(t.installation) ? [] : [new InstalledKind(t.descriptor.id, t.installation)]);
  }

  private checkListed(): void {
    if (!this.listed)
      return;
    const checksLatest = this.updateChecks.takeCheck();
    for (const entry of this.installed())
      void this.readVersions(entry.kind, entry.installation, checksLatest, checksLatest);
  }

  private readVersions(kind: string, installation: IProviderKindInstallation, checksLatest: boolean, isUnasked: boolean): Promise<void> {
    const running = this.reads.get(kind);
    if (this.installs.has(kind))
      return Promise.resolve();
    if (!Object.isUndefined(running) && (running.checksLatest || !checksLatest)) {
      running.isUnasked ||= isUnasked;
      return running.done;
    }
    const read = new ProviderKindsRead(checksLatest, isUnasked);
    this.reads.set(kind, read);
    read.done = installation.readVersions(checksLatest).then(versions => this.readEnded(kind, installation, read, versions),
      () => this.readEnded(kind, installation, read, this.versions.get(kind) ?? ProviderKindVersions.unknown));
    return read.done;
  }

  private readEnded(kind: string, installation: IProviderKindInstallation, read: ProviderKindsRead, found: ProviderKindVersions): void {
    if (this.reads.get(kind) !== read)
      return;
    this.reads.delete(kind);
    const known = this.versions.get(kind)?.latest ?? null;
    const versions = read.checksLatest || !Object.isNull(found.latest) ? found : new ProviderKindVersions(found.installed, known, found.notice, this.versions.get(kind)?.isWithdrawn ?? false);
    this.versions.set(kind, versions);
    if (!Object.isNull(versions.installed) && !Object.isNull(versions.latest) && Object.isNull(versions.update))
      this.failures.delete(kind);
    this.publish(kind, installation);
    if (read.checksLatest && !Object.isNull(found.latest) && installation.comesWithTeamRun !== true)
      for (const listener of this.checkListeners)
        listener(new CheckedKind(kind, this.registry.get(kind).descriptor.displayName, Object.isNull(versions.installed) ? null : versions.update, read.isUnasked));
  }

  private describe(kind: string, installation: IProviderKindInstallation): ProviderKindInstallation {
    const run = this.installs.get(kind);
    const versions = this.versions.get(kind) ?? ProviderKindVersions.unknown;
    const last = this.lastUpdates.get(kind);
    if (!Object.isUndefined(run))
      return new ProviderKindInstallation(kind, ProviderKindInstallState.Installing, null, run.received, run.total, versions.installed, null, run.cancellable, null, null,
        null, run.waits);
    if (installation.isInstalled)
      return new ProviderKindInstallation(kind, ProviderKindInstallState.Installed, this.failures.get(kind) ?? null, 0, 0, versions.installed, versions.update, true,
        null, installation.foundPath ?? null, versions.notice, false, last?.updatedVersion ?? null, ProviderKindsService.timeOf(last?.updatedAt ?? null), this.installsAt(kind));
    const unavailable = installation.unavailable;
    return Object.isNull(unavailable)
      ? new ProviderKindInstallation(kind, ProviderKindInstallState.NotInstalled, this.failures.get(kind) ?? installation.notInstalledReason ?? null)
      : new ProviderKindInstallation(kind, ProviderKindInstallState.Unavailable, unavailable, 0, 0, null, null, true, installation.missingTool);
  }

  private installsAt(kind: string): string | null {
    const last = this.lastUpdates.get(kind);
    const update = this.versions.get(kind)?.update ?? null;
    return Object.isUndefined(last) || Object.isNull(update) || last.version !== update ? null : ProviderKindsService.timeOf(last.installsAt());
  }

  private publish(kind: string, installation: IProviderKindInstallation): void {
    this.events.publish(new Event(EventName.ProviderKindInstallationChanged, this.describe(kind, installation).toJson()));
  }

  private requireInstallation(kind: string): IProviderKindInstallation {
    const adapter = this.registry.get(kind);
    if (Object.isNullOrUndefined(adapter.installation))
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatInstallUnavailable(adapter.descriptor.displayName), [kind]);
    return adapter.installation;
  }

  private async resolveProviderAsync(kind: string, providerId: string | null): Promise<Provider | null> {
    if (Object.isNull(providerId))
      return null;
    const provider = await this.providers.findAsync(providerId);
    if (Object.isNull(provider))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProviderNotFound(providerId), [providerId]);
    if (provider.kind !== kind)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatProviderMismatch(providerId, kind), [providerId, kind]);
    return provider;
  }

  private static timeOf(milliseconds: number | null): string | null {
    return Object.isNull(milliseconds) ? null : new Date(milliseconds).toISOString();
  }

  private static percent(received: number, total: number): number {
    return total === 0 ? 0 : Math.floor(received * Resources.percentScale / total);
  }
}
