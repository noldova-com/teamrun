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
  type PlanUsage,
  type PlanUsageParams,
  type Provider,
  type ProviderKind,
  type ProviderKindParams,
  ProviderKindInstallation,
  ProviderKindInstallState,
  ProviderListModelsParams,
  ProviderModel,
  type ProviderModelList,
  type ProviderTool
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
import { CheckedKind } from "../../models/checked-kind.js";
import { InstalledKind } from "../../models/installed-kind.js";
import { ProviderKindInstallRun } from "../../models/provider-kind-install-run.js";
import type { ProviderUpdateRecord } from "../../models/provider-update-record.js";
import { ProviderKindsRead } from "../../models/provider-kinds-read.js";
import { Resources } from "../../resources.js";
import { PlanUsageService } from "./plan-usage.service.js";
import type { ProviderKindRegistry } from "./provider-kind-registry.js";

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
  private readonly catalogs: Map<string, ProviderModelList> = new Map();
  private readonly keepSetting: ((providerId: string, list: ProviderModelList) => void) | null;
  private readonly lastUpdates: Map<string, ProviderUpdateRecord> = new Map();
  private readonly checkListeners: ((checked: CheckedKind) => void)[] = [];
  private readonly endListeners: ((kind: string, version: string | null) => void)[] = [];
  private listed: boolean = false;

  public constructor(registry: ProviderKindRegistry, providers: IProvidersService, events: IEventSink, updateChecks: IToolUpdateChecks,
    planUsage: IPlanUsageService = new PlanUsageService(events), teammates: ITeammatesService | null = null, log: ILog | null = null,
    keepSetting: ((providerId: string, list: ProviderModelList) => void) | null = null) {
    this.registry = registry;
    this.providers = providers;
    this.events = events;
    this.updateChecks = updateChecks;
    this.planUsage = planUsage;
    this.teammates = teammates;
    this.log = log;
    this.keepSetting = keepSetting;
    updateChecks.onAllowed(() => this.checkListed());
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
    const list = await this.registry.usingAsync(adapter, () => adapter.listModels(provider, params.refresh, params.workingDirectory));
    if (!Object.isNull(provider) && !list.partial && Object.isNull(params.workingDirectory)) {
      this.catalogs.set(provider.id, list);
      await this.keepExactModelsAsync(provider.id, list);
      await this.teammates?.clearUnlistedAsync(provider.id, list);
    }
    const planMode = adapter.planMode ?? null;
    return !Object.isNull(planMode) && list.modes.some(t => t.id === planMode) ? list.withPlanMode(planMode) : list;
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
      void this.readVersions(entry.kind, entry.installation, checksLatest);
    return Promise.resolve(installed.map(t => this.describe(t.kind, t.installation)));
  }

  public async checkInstallationsAsync(): Promise<readonly ProviderKindInstallation[]> {
    const installed = this.installed();
    await Promise.all(installed.map(t => this.readVersions(t.kind, t.installation, true)));
    return installed.map(t => this.describe(t.kind, t.installation));
  }

  public async checkUnaskedAsync(): Promise<void> {
    if (this.updateChecks.takeCheck())
      await this.checkInstallationsAsync();
  }

  public onChecked(listener: (checked: CheckedKind) => void): void {
    this.checkListeners.push(listener);
  }

  public onEnded(listener: (kind: string, version: string | null) => void): void {
    this.endListeners.push(listener);
  }

  public noteUpdated(record: ProviderUpdateRecord): void {
    this.lastUpdates.set(record.kind, record);
  }

  public async updateAsync(kind: string, version: string): Promise<ProviderUpdateOutcome> {
    if (this.installs.has(kind))
      return ProviderUpdateOutcome.Superseded;
    const run = new ProviderKindInstallRun();
    await this.begin(kind, this.requireInstallation(kind), run, version);
    return run.outcome;
  }

  public listTools(): Promise<readonly ProviderTool[]> {
    return Promise.all(this.registry.tools().map(t => t.check()));
  }

  public install(params: ProviderKindParams): Promise<ProviderKindInstallation> {
    const installation = this.requireInstallation(params.kind);
    const running = this.installs.get(params.kind)?.done ?? null;
    if (!Object.isNull(running))
      return running;
    const current = this.describe(params.kind, installation);
    if (current.state === ProviderKindInstallState.Installed && Object.isNull(current.update))
      return Promise.resolve(current);
    if (current.state === ProviderKindInstallState.Unavailable && !Object.isNull(current.reason))
      throw new ServiceException(ErrorCode.Unavailable, current.reason, [params.kind]);
    return this.begin(params.kind, installation, new ProviderKindInstallRun(), null);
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
    const provider = await this.resolveProviderAsync(params.kind, params.providerId);
    if (provider?.enabled === false)
      return null;
    const read = await this.registry.usingAsync(adapter, async () => await adapter.readPlanUsage?.(provider) ?? null);
    return Object.isNull(read) ? null : this.planUsage.record(params.kind, params.providerId, read.windows, readAt, read.plan);
  }

  private begin(kind: string, installation: IProviderKindInstallation, run: ProviderKindInstallRun, version: string | null): Promise<ProviderKindInstallation> {
    this.installs.set(kind, run);
    this.reads.delete(kind);
    const done = this.run(kind, installation, run, version);
    run.done = done;
    this.publish(kind, installation);
    return done;
  }

  private async run(kind: string, installation: IProviderKindInstallation, run: ProviderKindInstallRun, version: string | null): Promise<ProviderKindInstallation> {
    const before = this.versions.get(kind) ?? ProviderKindVersions.unknown;
    const adapter = this.registry.get(kind);
    let hold: Disposable | null = null;
    try {
      if (installation.updatesWhenUnused === true || installation.replacesFilesInPlace === true)
        hold = await this.holdAsync(kind, installation, run);
      if (!Object.isNull(version) && !await ProviderKindsService.isNewestAsync(installation, version)) {
        run.outcome = ProviderUpdateOutcome.Superseded;
        return this.describe(kind, installation);
      }
      if (!Object.isNull(hold))
        await this.retireAsync(adapter);
      await installation.install((received, total) => {
        const shown = ProviderKindsService.percent(run.received, run.total);
        run.received = received;
        run.total = total;
        if (ProviderKindsService.percent(received, total) !== shown)
          this.publish(kind, installation);
      }, run.controller.signal, () => {
        run.cancellable = false;
        this.publish(kind, installation);
      });
      this.failures.delete(kind);
      this.versions.set(kind, new ProviderKindVersions(before.installed, null));
      run.outcome = ProviderUpdateOutcome.Updated;
      await this.retireAsync(adapter);
    }
    catch (error) {
      if (!run.controller.signal.aborted) {
        const reason = (error instanceof Error ? error.message : String(error)) || Resources.installFailed;
        this.failures.set(kind, reason);
        throw new ServiceException(ErrorCode.Unavailable, reason, [kind]);
      }
    }
    finally {
      hold?.[Symbol.dispose]();
      this.installs.delete(kind);
      if (!Object.isNull(before.installed) && run.outcome === ProviderUpdateOutcome.Updated)
        this.endUpdate(kind, before.latest);
      if (!Object.isNull(before.installed) && run.controller.signal.aborted)
        this.endUpdate(kind, null);
      this.publish(kind, installation);
      void this.readVersions(kind, installation, run.outcome === ProviderUpdateOutcome.Superseded
        || run.outcome === ProviderUpdateOutcome.Updated && this.updateChecks.takeCheck());
    }
    return this.describe(kind, installation);
  }

  private async retireAsync(adapter: IProviderAdapter): Promise<void> {
    try {
      await adapter.retireProgramsAsync?.();
    }
    catch (error) {
      this.log?.write(Resources.formatProgramsNotClosed(adapter.descriptor.id, Resources.formatFailureKind(error)));
    }
  }

  private endUpdate(kind: string, version: string | null): void {
    for (const listener of this.endListeners)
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
      void this.readVersions(entry.kind, entry.installation, checksLatest);
  }

  private readVersions(kind: string, installation: IProviderKindInstallation, checksLatest: boolean): Promise<void> {
    const running = this.reads.get(kind);
    if (this.installs.has(kind))
      return Promise.resolve();
    if (!Object.isUndefined(running) && (running.checksLatest || !checksLatest))
      return running.done;
    const read = new ProviderKindsRead(checksLatest);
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
        listener(new CheckedKind(kind, this.registry.get(kind).descriptor.displayName, Object.isNull(versions.installed) ? null : versions.update));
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
        null, installation.foundPath ?? null, versions.notice, false, last?.updatedVersion ?? null, ProviderKindsService.timeOf(last?.updatedAt ?? null));
    const unavailable = installation.unavailable;
    return Object.isNull(unavailable)
      ? new ProviderKindInstallation(kind, ProviderKindInstallState.NotInstalled, this.failures.get(kind) ?? installation.notInstalledReason ?? null)
      : new ProviderKindInstallation(kind, ProviderKindInstallState.Unavailable, unavailable, 0, 0, null, null, true, installation.missingTool);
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

  private static async isNewestAsync(installation: IProviderKindInstallation, version: string): Promise<boolean> {
    const versions = await installation.readVersions(true);
    return !versions.isWithdrawn && versions.latest === version;
  }

  private static percent(received: number, total: number): number {
    return total === 0 ? 0 : Math.floor(received * Resources.percentScale / total);
  }
}
