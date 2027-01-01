/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { chmodSync, existsSync, mkdirSync, readdirSync, rmdirSync, rmSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";

import "@noldova/context.core";
import { ChangeOperation, type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import {
  type ChatMember,
  AuthStatus,
  DiscoveredProfile,
  ErrorCode,
  Event,
  EventName,
  FirstLaunch,
  NameOrder,
  ProfileFolderName,
  ProfileFolderPath,
  Provider,
  type ProviderCreateParams,
  type ProviderEnabledParams,
  type ProviderIdParams,
  ProviderMcpServerList,
  type ProviderProfileDiscoverParams,
  ProviderProfileDiscovery,
  type ProviderSignInCommand,
  ProviderSignIns,
  type ProviderUpdateParams,
  Resources as ProtocolResources,
  SignInLinkPayload,
  Teammate,
  TeammateName,
  TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { CheckedProvider } from "../../models/checked-provider.js";
import { Guid } from "../../models/guid.js";
import { SignInCheck } from "../../models/sign-in-check.js";
import { SignOutFailure } from "../../models/sign-out-failure.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { ProviderAccounts } from "./provider-accounts.js";

export class ProvidersService implements IProvidersService {
  private readonly context: DatabaseContext;
  private readonly registry: ProviderKindRegistry;
  private readonly chats: IChatsService;
  private readonly events: IEventSink;
  private readonly signInTimeout: number;
  private readonly log: ILog | null;
  private readonly signIns: Map<string, AbortController> = new Map();
  private readonly signOuts: Map<string, string> = new Map();
  private readonly accounts: ProviderAccounts = new ProviderAccounts();
  private checksStopped: boolean = false;
  private readonly signOutRuns: Map<string, number> = new Map();
  private readonly recordedChecks: Map<string, number> = new Map();
  private startedChecks: number = 0;
  private readonly discoveries: Map<string, Promise<ProviderProfileDiscovery>> = new Map();

  public constructor(context: DatabaseContext, registry: ProviderKindRegistry, chats: IChatsService, events: IEventSink,
    signInTimeout: number = Resources.signInTimeout, log: ILog | null = null) {
    this.context = context;
    this.registry = registry;
    this.chats = chats;
    this.events = events;
    this.signInTimeout = signInTimeout;
    this.log = log;
  }

  public async listAsync(transaction?: SqlTransaction): Promise<readonly Provider[]> {
    const records = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectProviders));
    return NameOrder.sort(records.map(t => ProvidersService.read(t)), t => t.kind, t => t.label);
  }

  public async findUsualAsync(kind: string, transaction?: SqlTransaction): Promise<Provider | null> {
    const usual = this.registry.has(kind) ? this.registry.get(kind).descriptor.profile?.usualFolder ?? null : null;
    return Object.isNull(usual) ? null : (await this.listAsync(transaction)).find(t => t.kind === kind && ProfileFolderPath.isSame(t.profileDir, usual)) ?? null;
  }

  public async findAsync(providerId: string, transaction?: SqlTransaction): Promise<Provider | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectProviderById, [providerId]));
    if (Object.isUndefined(record))
      return null;

    return ProvidersService.read(record);
  }

  public async createAsync(params: ProviderCreateParams): Promise<Provider> {
    if (!this.registry.has(params.kind))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatKindNotRegistered(params.kind), [params.kind]);
    if (!Object.isNull(params.profileDir) && !isAbsolute(params.profileDir))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatProfileDirNotAbsolute(params.profileDir), [params.profileDir]);

    const profileDir = Object.isNull(params.profileDir) ? this.newProfileDir(params.kind, params.label) : resolve(params.profileDir);
    const now = new Date().toISOString();
    const id = Guid.createVersion7().toString();
    const ownMcpServers = Object.isNull(this.registry.get(params.kind).descriptor.ownMcpServersUnavailable);
    const serverAddress = Object.isNull(params.serverAddress) ? null : this.serverAddressOf(params.kind, params.serverAddress);
    const provider = new Provider(id, params.kind, params.label, profileDir, AuthStatus.Unknown, null, null, null, null, now, true, ownMcpServers, null,
      null, serverAddress);
    let made = false;
    let created = false;
    try {
      await this.context.database.connection.runInTransactionAsync(async transaction => {
        await this.requireFreeFolderAsync(profileDir, null, transaction);
        await this.requireFreeKindAsync(params.kind, transaction);
        const json = JSON.stringify(provider.toJson());
        await transaction.executeAsync(new SqlQuery(Resources.insertProvider, [provider.id, provider.kind, json, now, now]));
        await this.context.database.changeFeed.appendAsync(ChangeEntity.Provider, provider.id, ChangeOperation.Insert, json, transaction);
        if (Object.isNull(params.profileDir)) {
          created = ProvidersService.makeProfileDir(params.label, profileDir);
          made = true;
          this.registry.get(provider.kind).prepareProfile?.(provider);
        }
        else
          this.prepareChosenProfile(provider);
      });
    }
    catch (error) {
      if (created)
        rmSync(profileDir, { recursive: true, force: true });
      else if (made)
        ProvidersService.removeEmptyFolder(profileDir);
      throw error;
    }
    return provider;
  }

  public async updateAsync(params: ProviderUpdateParams,
    leftAsync?: (before: Provider, after: Provider, members: readonly ChatMember[], transaction: SqlTransaction) => Promise<void>): Promise<Provider> {
    if (!isAbsolute(params.profileDir))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatProfileDirNotAbsolute(params.profileDir), [params.profileDir]);
    const binaryPath = Object.isNull(params.binaryPath) ? null : params.binaryPath.trim();
    const chosen = Object.isNull(binaryPath) || binaryPath === String.empty ? null : binaryPath;
    if (!Object.isNull(chosen) && !isAbsolute(chosen))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatBinaryPathNotAbsolute(chosen), [chosen]);

    const before: Provider[] = [];
    const updated = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.requireAsync(params.providerId, transaction);
      before.push(current);
      const unavailable = params.ownMcpServers === true ? this.registry.get(current.kind).descriptor.ownMcpServersUnavailable : null;
      if (!Object.isNull(unavailable))
        throw new ServiceException(ErrorCode.InvalidParams, unavailable, [current.kind]);
      if (!Object.isNull(chosen) && !this.registry.get(current.kind).descriptor.choosesServerPath)
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatBinaryPathUnavailable(current.kind), [current.kind]);
      const serverAddress = Object.isNull(params.serverAddress) ? null : this.serverAddressOf(current.kind, params.serverAddress);
      const moved = current.withProfile(params.label, resolve(params.profileDir));
      await this.requireFreeFolderAsync(moved.profileDir, moved.id, transaction);
      const kept = moved.profileDir === current.profileDir ? moved : moved.withOwnMcpServers(false);
      const switched = Object.isNull(params.ownMcpServers) ? kept : kept.withOwnMcpServers(params.ownMcpServers);
      const pathed = Object.isNull(binaryPath) ? switched : switched.withBinaryPath(Object.isNull(chosen) ? null : resolve(chosen));
      const provider = Object.isNull(params.serverAddress) ? pathed : pathed.withServerAddress(serverAddress);
      if (provider.profileDir !== current.profileDir || provider.serverAddress !== current.serverAddress) {
        const left = await this.chats.resetProviderSessionsAsync(provider.id, transaction);
        await leftAsync?.(current, provider, left, transaction);
      }
      if (provider.profileDir !== current.profileDir)
        this.prepareChosenProfile(provider);
      const now = new Date().toISOString();
      const json = JSON.stringify(provider.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateProvider, [json, now, provider.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Provider, provider.id, ChangeOperation.Update, json, transaction);
      await this.forgetAccountAsync(current, provider, transaction);
      return provider;
    });
    for (const previous of before)
      this.accounts.settle(previous, updated);
    this.events.publish(new Event(EventName.ProviderUpdated, updated.toJson()));
    for (const previous of before)
      if (!Object.isNull(previous.apiKeyId) && (previous.profileDir !== updated.profileDir || previous.serverAddress !== updated.serverAddress))
        await this.releaseAsync(previous);
    return updated;
  }

  public async listOwnMcpServersAsync(params: ProviderIdParams): Promise<ProviderMcpServerList> {
    const provider = await this.requireAsync(params.providerId);
    const adapter = this.registry.get(provider.kind);
    const servers = await this.registry.usingAsync(adapter, async () => await adapter.listOwnMcpServers?.(provider) ?? null);
    return new ProviderMcpServerList(provider.id, servers);
  }

  public async setApiKeyAsync(providerId: string, apiKeyId: string | null): Promise<Provider> {
    const before: Provider[] = [];
    const updated = await this.changeAsync(providerId, t => {
      before.push(t);
      return t.withApiKey(apiKeyId);
    });
    this.events.publish(new Event(EventName.ProviderUpdated, updated.toJson()));
    for (const previous of before)
      if (previous.apiKeyId !== updated.apiKeyId)
        await this.releaseAsync(previous);
    return updated;
  }

  public async setEnabledAsync(params: ProviderEnabledParams): Promise<Provider> {
    const before: Provider[] = [];
    const updated = await this.changeAsync(params.providerId, t => {
      before.push(t);
      return t.withEnabled(params.enabled);
    });
    if (!updated.enabled)
      this.signIns.get(updated.id)?.abort();
    this.events.publish(new Event(EventName.ProviderUpdated, updated.toJson()));
    for (const previous of before)
      if (previous.enabled && !updated.enabled)
        await this.releaseAsync(previous);
    return updated;
  }

  public async checkAsync(params: ProviderIdParams): Promise<Provider> {
    return (await this.checkEnabledAsync(params)).provider;
  }

  private async checkEnabledAsync(params: ProviderIdParams): Promise<CheckedProvider> {
    return await this.checkProviderAsync(await this.requireEnabledAsync(params.providerId), () => true);
  }

  public onAccountChanged(listener: (provider: Provider) => void): void {
    this.accounts.onChanged(listener);
  }

  public stopChecks(): void {
    this.checksStopped = true;
  }

  private async checkProviderAsync(provider: Provider, saves: (current: Provider) => boolean): Promise<CheckedProvider> {
    if (this.checksStopped || this.signOuts.get(provider.id) === provider.profileDir)
      return new CheckedProvider(provider, provider.authStatus, null);
    const signOutRuns = this.signOutRuns.get(provider.id);
    const check = ++this.startedChecks;
    const adapter = this.registry.get(provider.kind);
    const answer = await this.registry.usingAsync(adapter, () => adapter.checkSignIn(provider)).catch((error: unknown) => {
      this.log?.write(Resources.formatSignInCheckFailed(provider.kind, provider.id, Resources.formatFailureKind(error)));
      throw error;
    });
    if (this.checksStopped)
      return new CheckedProvider(provider, provider.authStatus, null);
    if (answer.authStatus === AuthStatus.Error)
      this.log?.write(Resources.formatSignInCheckFailed(provider.kind, provider.id, Resources.signInCheckErrorKind));
    const now = new Date().toISOString();
    const before: Provider[] = [];
    const checked = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.requireAsync(provider.id, transaction);
      if (current.profileDir !== provider.profileDir || current.serverAddress !== provider.serverAddress || current.apiKeyId !== provider.apiKeyId
        || this.signOutRuns.get(provider.id) !== signOutRuns || (this.recordedChecks.get(provider.id) ?? 0) > check || !saves(current))
        return null;

      const result = current.withCheck(answer.authStatus, answer.identity, answer.harnessVersion, now, answer.error);
      const json = JSON.stringify(result.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateProvider, [json, now, result.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Provider, result.id, ChangeOperation.Update, json, transaction);
      await this.forgetAccountAsync(current, result, transaction);
      this.recordedChecks.set(provider.id, check);
      before.push(current);
      return result;
    });
    if (Object.isNull(checked)) {
      const current = await this.requireAsync(provider.id);
      return new CheckedProvider(current, current.authStatus, null);
    }

    for (const previous of before)
      this.accounts.settle(previous, checked);
    this.events.publish(new Event(EventName.ProviderUpdated, checked.toJson()));
    return new CheckedProvider(checked, answer.ownStatus, check);
  }

  public async noteSignInRefusedAsync(params: ProviderIdParams, isOnItsAccount: () => boolean): Promise<Provider> {
    const { provider: checked, recordedCheck } = await this.checkEnabledAsync(params);
    if (Object.isNull(recordedCheck) || checked.authStatus !== AuthStatus.LoggedIn)
      return checked;
    const noted = await this.changeAsync(checked.id, t =>
      this.recordedChecks.get(t.id) !== recordedCheck || t.authStatus !== AuthStatus.LoggedIn
        || t.lastCheckedAt !== checked.lastCheckedAt || !isOnItsAccount() ? t
        : t.withCheck(AuthStatus.Expired, t.identity, t.harnessVersion, t.lastCheckedAt, null));
    this.events.publish(new Event(EventName.ProviderUpdated, noted.toJson()));
    return noted;
  }

  public async signInAsync(params: ProviderIdParams, signal?: AbortSignal): Promise<Provider> {
    const provider = await this.requireEnabledAsync(params.providerId);
    const adapter = this.registry.get(provider.kind);
    ProvidersService.throwIfOnServer(provider);
    if (!adapter.descriptor.supportsSignIn)
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatSignInUnavailable(adapter.descriptor.displayName), [provider.kind]);
    if (this.signIns.has(provider.id))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSignInInProgress(provider.label), [provider.id]);
    if (this.signOuts.has(provider.id))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSignOutInProgress(provider.label), [provider.id]);
    if (signal?.aborted === true)
      return provider;
    const controller = new AbortController();
    this.signIns.set(provider.id, controller);
    this.publishSignIns();
    let timedOut = false;
    let unfinished = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.signInTimeout);
    const stop = (): void => controller.abort();
    signal?.addEventListener(Resources.abortEvent, stop, { once: true });
    try {
      try {
        await this.registry.usingAsync(adapter, () => adapter.signIn(provider, controller.signal,
          { openLink: url => this.events.publish(new Event(EventName.SignInLink, new SignInLinkPayload(provider.id, url).toJson())) }), controller.signal);
      }
      catch (error) {
        unfinished = true;
        if (!controller.signal.aborted)
          throw error;
        if (timedOut)
          throw new ServiceException(ErrorCode.Unavailable, Resources.formatSignInTimedOut(provider.label), [provider.id]);
        return await this.requireAsync(provider.id);
      }
      finally {
        clearTimeout(timer);
        signal?.removeEventListener(Resources.abortEvent, stop);
      }
      const current = await this.requireAsync(provider.id);
      return current.enabled ? await this.checkAsync(params) : current;
    }
    finally {
      this.signIns.delete(provider.id);
      this.publishSignIns();
      if (unfinished)
        void this.checkUnfinishedAsync(provider.id).catch(ProvidersService.ignore);
    }
  }

  private async checkUnfinishedAsync(providerId: string): Promise<void> {
    const provider = await this.findAsync(providerId);
    if (!Object.isNull(provider) && ProvidersService.isNeverChecked(provider))
      await this.checkProviderAsync(provider, t => ProvidersService.isNeverChecked(t));
  }

  private static isNeverChecked(provider: Provider): boolean {
    return provider.enabled && provider.authStatus === AuthStatus.Unknown;
  }

  public async readSignInCommandAsync(params: ProviderIdParams): Promise<ProviderSignInCommand | null> {
    const provider = await this.requireEnabledAsync(params.providerId);
    ProvidersService.throwIfOnServer(provider);
    return await this.registry.get(provider.kind).readSignInCommand?.(provider) ?? null;
  }

  private static ignore(): void { }

  private static throwIfOnServer(provider: Provider): void {
    if (!Object.isNull(provider.serverAddress))
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatServerAccountUnavailable(provider.label), [provider.id]);
  }

  public cancelSignIn(params: ProviderIdParams): void {
    this.signIns.get(params.providerId)?.abort();
  }

  public listSignIns(): ProviderSignIns {
    return new ProviderSignIns([...this.signIns.keys()]);
  }

  public async signOutAsync(params: ProviderIdParams): Promise<Provider> {
    const provider = await this.requireEnabledAsync(params.providerId);
    const adapter = this.registry.get(provider.kind);
    ProvidersService.throwIfOnServer(provider);
    if (!adapter.descriptor.supportsSignOut || Object.isUndefined(adapter.signOut))
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatSignOutUnavailable(adapter.descriptor.displayName), [provider.kind]);
    if (this.signIns.has(provider.id))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSignInInProgress(provider.label), [provider.id]);
    if (this.signOuts.has(provider.id))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSignOutInProgress(provider.label), [provider.id]);
    const signOut = adapter.signOut.bind(adapter);
    this.signOuts.set(provider.id, provider.profileDir);
    this.signOutRuns.set(provider.id, (this.signOutRuns.get(provider.id) ?? 0) + 1);
    const failure = await this.registry.usingAsync(adapter, () => signOut(provider)).then(() => null, (error: unknown) => {
      this.log?.write(Resources.formatSignOutFailed(provider.kind, provider.id, Resources.formatFailureKind(error)));
      return new SignOutFailure(error);
    }).finally(() => this.signOuts.delete(provider.id));
    const current = await this.recordUnknownAsync(provider);
    const checked = current.profileDir !== provider.profileDir || !current.enabled ? new CheckedProvider(current, current.authStatus, null)
      : await this.checkEnabledAsync(params).catch((error: unknown) => { throw Object.isNull(failure) ? error : failure.error; });
    const settled = checked.provider;
    const ownFolder = settled.enabled && settled.profileDir === provider.profileDir;
    const own = ownFolder ? await this.ownStatusAsync(adapter, checked) : checked.ownStatus;
    if (Object.isNull(failure)) {
      if (ownFolder && own === AuthStatus.LoggedIn)
        throw new ServiceException(ErrorCode.Unavailable, Resources.formatStillSignedIn(settled.label), [settled.id]);
      if (ownFolder && !Object.isNull(settled.apiKeyId) && (own === AuthStatus.Error || own === AuthStatus.Unknown))
        throw new ServiceException(ErrorCode.Unavailable, Resources.formatSignOutUnverified(settled.label), [settled.id]);
      return settled;
    }
    if (ownFolder && own === AuthStatus.LoggedOut)
      return settled;
    throw failure.error;
  }

  private async ownStatusAsync(adapter: IProviderAdapter, checked: CheckedProvider): Promise<AuthStatus> {
    if (Object.isNull(checked.provider.apiKeyId))
      return checked.ownStatus;
    const profile = checked.provider.withApiKey(null);
    try {
      return (await this.registry.usingAsync(adapter, () => adapter.checkSignIn(profile))).ownStatus;
    }
    catch {
      return AuthStatus.Unknown;
    }
  }

  private async releaseAsync(provider: Provider): Promise<void> {
    if (!this.registry.has(provider.kind))
      return;
    const adapter = this.registry.get(provider.kind);
    if (Object.isUndefined(adapter.releaseProviderAsync))
      return;
    try {
      await adapter.releaseProviderAsync(provider);
    }
    catch (error) {
      this.log?.write(Resources.formatProviderReleaseFailed(provider.kind, provider.id, Resources.formatFailureKind(error)));
    }
  }

  public async discoverAsync(params: ProviderProfileDiscoverParams): Promise<ProviderProfileDiscovery> {
    const kinds = Object.isNull(params.kinds) ? this.registry.all().map(t => t.descriptor.id) : [...new Set(params.kinds)];
    const adapters = kinds.map(t => this.registry.get(t));
    if (!params.checksSignIns)
      return await this.listFoldersAsync(adapters);
    const key = kinds.toSorted().join(Resources.discoveryKeySeparator);
    const discovery = this.discoveries.get(key) ?? this.startSearchAsync(key, adapters);
    const found = await discovery;
    const used = await this.usedFoldersAsync();
    return new ProviderProfileDiscovery(found.profiles.filter(u => !ProvidersService.isUsed(u.profileDir, used)));
  }

  public async deleteAsync(params: ProviderIdParams, leavingAsync?: (provider: Provider, transaction: SqlTransaction) => Promise<void>): Promise<void> {
    const removed = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const provider = await this.requireAsync(params.providerId, transaction);
      await leavingAsync?.(provider, transaction);
      await transaction.executeAsync(new SqlQuery(Resources.deleteProvider, [provider.id]));
      await transaction.executeAsync(new SqlQuery(Resources.deleteAccountLimit, [provider.id]));
      await this.context.recordDeletionAsync(ChangeEntity.Provider, provider.id, transaction);
      await this.forgetFallbacksOnAsync(provider.id, transaction);
      await this.chats.forgetKeptSessionsAsync(provider.id, transaction);
      return provider;
    });
    this.signIns.get(params.providerId)?.abort();
    this.removeEmptyOwnFolder(removed);
    await this.releaseAsync(removed);
  }

  public async releaseAllAsync(): Promise<void> {
    for (const provider of await this.listAsync())
      await this.releaseAsync(provider);
  }

  public async readFirstLaunchAsync(transaction?: SqlTransaction): Promise<FirstLaunch> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectPreference, [Resources.firstLaunchPreference]));
    return Object.isUndefined(record) ? new FirstLaunch(null) : FirstLaunch.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
  }

  public async finishFirstLaunchAsync(): Promise<FirstLaunch> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const previous = await this.readFirstLaunchAsync(transaction);
      if (previous.isFinished)
        return previous;
      const finished = new FirstLaunch(new Date().toISOString());
      const json = JSON.stringify(finished.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.upsertPreference, [Resources.firstLaunchPreference, json, finished.finishedAt]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Preference, Resources.firstLaunchPreference, ChangeOperation.Insert, json, transaction);
      return finished;
    });
  }

  private startSearchAsync(key: string, adapters: readonly IProviderAdapter[]): Promise<ProviderProfileDiscovery> {
    const discovery = this.searchAsync(adapters).finally(() => this.discoveries.delete(key));
    this.discoveries.set(key, discovery);
    return discovery;
  }

  private async searchAsync(adapters: readonly IProviderAdapter[]): Promise<ProviderProfileDiscovery> {
    const used = await this.usedFoldersAsync();
    const found = adapters.flatMap(adapter => {
      const refreshed = this.refreshForSearchAsync(adapter);
      return this.foldersOf(adapter).filter(t => !ProvidersService.isUsed(t, used)).map(t => refreshed.then(() => this.profileOf(adapter, t)));
    });
    return ProvidersService.inOrder(adapters, await Promise.all(found));
  }

  private async listFoldersAsync(adapters: readonly IProviderAdapter[]): Promise<ProviderProfileDiscovery> {
    const used = await this.usedFoldersAsync();
    return ProvidersService.inOrder(adapters, adapters.flatMap(adapter => this.foldersOf(adapter).filter(t => !ProvidersService.isUsed(t, used))
      .map(t => ProvidersService.uncheckedOf(adapter, t))));
  }

  private static inOrder(adapters: readonly IProviderAdapter[], profiles: readonly DiscoveredProfile[]): ProviderProfileDiscovery {
    const order = (profile: DiscoveredProfile): number => adapters.findIndex(t => t.descriptor.id === profile.kind);
    return new ProviderProfileDiscovery(profiles.toSorted((a, b) => order(a) - order(b) || Number(b.usual) - Number(a.usual) || a.label.localeCompare(b.label)));
  }

  private async refreshForSearchAsync(adapter: IProviderAdapter): Promise<void> {
    try {
      await this.registry.refreshDescriptorAsync(adapter, true);
    }
    catch (error) {
      this.log?.write(Resources.formatDescriptorNotRefreshed(adapter.descriptor.id, error instanceof Error ? error.name : typeof error));
    }
  }

  private foldersOf(adapter: IProviderAdapter): readonly string[] {
    const search = adapter.profileSearch;
    if (Object.isUndefined(search))
      return [];
    const own = join(this.context.dataDirectory, ProtocolResources.profilesDirectoryName, adapter.descriptor.id);
    const places = [...search.folders.flatMap(t => [t, ...ProvidersService.foldersIn(dirname(t)).filter(u => basename(u).startsWith(basename(t)))]),
      ...ProvidersService.foldersIn(own)];
    return places.filter((t, index) => places.findIndex(u => ProfileFolderPath.isSame(u, t)) === index)
      .filter(t => !search.skipped.some(u => ProfileFolderPath.isSame(u, t)) && search.entries.some(u => existsSync(join(t, u))));
  }

  private async profileOf(adapter: IProviderAdapter, folder: string): Promise<DiscoveredProfile> {
    const unchecked = ProvidersService.uncheckedOf(adapter, folder);
    const provider = new Provider(Guid.createVersion7().toString(), unchecked.kind, unchecked.label, folder, AuthStatus.Unknown, null, null, null, null, new Date().toISOString());
    const checking = this.registry.usingAsync(adapter,
      () => adapter.checkFoundSignIn?.(provider) ?? Promise.resolve(new SignInCheck(AuthStatus.Unknown, null, null, null)));
    const check = await checking.catch((error: unknown) => {
      this.log?.write(Resources.formatFoundProfileCheckFailed(unchecked.kind, Resources.formatFailureKind(error)));
      return null;
    });
    return new DiscoveredProfile(unchecked.kind, folder, unchecked.label, unchecked.usual, check?.authStatus ?? AuthStatus.Error, check?.identity ?? null);
  }

  private static uncheckedOf(adapter: IProviderAdapter, folder: string): DiscoveredProfile {
    const descriptor = adapter.descriptor;
    const usualFolder = descriptor.profile?.usualFolder ?? null;
    const usual = !Object.isNull(usualFolder) && ProfileFolderPath.isSame(folder, usualFolder);
    const label = usual ? descriptor.displayName : basename(folder).replace(Resources.leadingDotsPattern, String.empty);
    return new DiscoveredProfile(descriptor.id, folder, label, usual, AuthStatus.Unknown);
  }

  private async usedFoldersAsync(): Promise<readonly string[]> {
    return (await this.listAsync()).map(t => t.profileDir);
  }

  private static isUsed(folder: string, used: readonly string[]): boolean {
    return used.some(t => ProfileFolderPath.isSame(t, folder));
  }

  private static foldersIn(directory: string): readonly string[] {
    try {
      return readdirSync(directory, { withFileTypes: true }).filter(t => t.isDirectory()).map(t => join(directory, t.name));
    }
    catch {
      return [];
    }
  }

  private newProfileDir(kind: string, label: string): string {
    const name = ProfileFolderName.of(label);
    if (Object.isNull(name))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatProfileFolderNameless(label), [label]);

    return join(this.context.dataDirectory, ProtocolResources.profilesDirectoryName, kind, name);
  }

  private removeEmptyOwnFolder(provider: Provider): void {
    if (!ProfileFolderPath.isSame(dirname(provider.profileDir), join(this.context.dataDirectory, ProtocolResources.profilesDirectoryName, provider.kind)))
      return;
    ProvidersService.removeEmptyFolder(provider.profileDir);
  }

  private static removeEmptyFolder(folder: string): void {
    try {
      rmdirSync(folder);
    }
    catch {
      return;
    }
  }

  private static isSameFolder(first: string, second: string): boolean {
    try {
      const one = statSync(first, { bigint: true });
      const other = statSync(second, { bigint: true });
      return one.dev === other.dev && one.ino === other.ino;
    }
    catch {
      return false;
    }
  }

  private prepareChosenProfile(provider: Provider): void {
    if (ProvidersService.isEmptyFolder(provider.profileDir))
      this.registry.get(provider.kind).prepareProfile?.(provider);
  }

  private static isEmptyFolder(folder: string): boolean {
    try {
      return readdirSync(folder).length === 0;
    }
    catch {
      return false;
    }
  }

  private static makeProfileDir(label: string, profileDir: string): boolean {
    mkdirSync(dirname(profileDir), { recursive: true, mode: Resources.profileDirectoryMode });
    try {
      mkdirSync(profileDir, { mode: Resources.profileDirectoryMode });
      return true;
    }
    catch (error) {
      if (FileSystemErrors.isFileSystemError(error) && error.code === Resources.existsErrorCode && ProvidersService.isEmptyFolder(profileDir)) {
        chmodSync(profileDir, Resources.profileDirectoryMode);
        return false;
      }
      if (FileSystemErrors.isFileSystemError(error) && error.code === Resources.existsErrorCode)
        throw new ServiceException(ErrorCode.Conflict, Resources.formatProfileFolderExists(label, profileDir), [profileDir]);
      throw error;
    }
  }

  private async forgetFallbacksOnAsync(providerId: string, transaction: SqlTransaction): Promise<void> {
    const now = new Date().toISOString();
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectTeammates))) {
      const teammate = Teammate.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
      const kept = teammate.fallbacks.filter(t => t.providerId !== providerId);
      if (kept.length === teammate.fallbacks.length)
        continue;
      const changed = TeammateUpdateParams.of(teammate.id, { fallbacks: kept }).applyTo(teammate, now);
      const json = JSON.stringify(changed.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateTeammate, [TeammateName.key(changed.name), json, now, changed.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Teammate, changed.id, ChangeOperation.Update, json, transaction);
    }
  }

  private publishSignIns(): void {
    this.events.publish(new Event(EventName.ProviderSignInsChanged, this.listSignIns().toJson()));
  }

  private async recordUnknownAsync(provider: Provider): Promise<Provider> {
    const now = new Date().toISOString();
    const [current, unknown] = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.requireAsync(provider.id, transaction);
      if (current.profileDir !== provider.profileDir || current.enabled)
        return [current, null] as const;
      const unknown = current.withCheck(AuthStatus.Unknown, null, current.harnessVersion, current.lastCheckedAt, null);
      const json = JSON.stringify(unknown.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateProvider, [json, now, unknown.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Provider, unknown.id, ChangeOperation.Update, json, transaction);
      return [current, unknown] as const;
    });
    if (Object.isNull(unknown))
      return current;
    this.accounts.settle(current, unknown);
    this.events.publish(new Event(EventName.ProviderUpdated, unknown.toJson()));
    return unknown;
  }

  private async requireEnabledAsync(providerId: string): Promise<Provider> {
    const provider = await this.requireAsync(providerId);
    if (!provider.enabled)
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatProviderDisabled(provider.label), [provider.id]);

    return provider;
  }

  private async forgetAccountAsync(before: Provider, after: Provider, transaction: SqlTransaction): Promise<void> {
    if (!this.accounts.isChange(before, after))
      return;
    this.registry.leaveAccount(after.id);
    await transaction.executeAsync(new SqlQuery(Resources.deleteAccountLimit, [after.id]));
    await transaction.executeAsync(new SqlQuery(Resources.forgetModelNames, [after.id]));
  }

  private async changeAsync(providerId: string, change: (provider: Provider) => Provider): Promise<Provider> {
    const before: Provider[] = [];
    const changed = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.requireAsync(providerId, transaction);
      const provider = change(current);
      const now = new Date().toISOString();
      const json = JSON.stringify(provider.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateProvider, [json, now, provider.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Provider, provider.id, ChangeOperation.Update, json, transaction);
      await this.forgetAccountAsync(current, provider, transaction);
      before.push(current);
      return provider;
    });
    for (const previous of before)
      this.accounts.settle(previous, changed);
    return changed;
  }

  private async requireAsync(providerId: string, transaction?: SqlTransaction): Promise<Provider> {
    const provider = await this.findAsync(providerId, transaction);
    if (Object.isNull(provider))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProviderNotFound(providerId), [providerId]);

    return provider;
  }

  private serverAddressOf(kind: string, text: string): string | null {
    if (text.trim() === String.empty)
      return null;
    if (!this.registry.get(kind).descriptor.takesServerAddress)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatServerAddressUnavailable(kind), [kind]);
    const address = Provider.serverAddressOf(text);
    if (Object.isNull(address))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.serverAddressInvalid, []);
    return address;
  }

  private async requireFreeKindAsync(kind: string, transaction: SqlTransaction): Promise<void> {
    const single = this.registry.get(kind).descriptor.singleAccount;
    if (!Object.isNull(single) && (await this.listAsync(transaction)).some(t => t.kind === kind))
      throw new ServiceException(ErrorCode.Conflict, single, [kind]);
  }

  private async requireFreeFolderAsync(profileDir: string, providerId: string | null, transaction: SqlTransaction): Promise<void> {
    const owner = (await this.listAsync(transaction)).find(t => t.id !== providerId
      && (ProfileFolderPath.isSame(t.profileDir, profileDir) || ProvidersService.isSameFolder(t.profileDir, profileDir)));
    if (!Object.isUndefined(owner))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatProfileFolderInUse(owner.label, profileDir), [profileDir]);
  }

  private static read(record: DataRecord): Provider {
    return Provider.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
  }
}
