/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import {
  AuthStatus,
  ClaudeKeyGate,
  type DiscoveredProfile,
  NameOrder,
  type PlanUsage,
  type Provider,
  ProviderIdentity,
  type ProviderKindInstallation,
  ProviderKindInstallState,
  Resources as ProtocolResources,
  type UsageResets
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ProviderFoundRow } from "../models/provider-found-row";
import { ProviderGroup } from "../models/provider-group";
import { ProviderRow } from "../models/provider-row";
import { ResetChoice } from "../models/reset-choice";
import { ResetOffer } from "../models/reset-offer";
import type { ChatStoreService } from "./chat-store.service";
import type { UsageFormatterService } from "./usage-formatter.service";

export class ProviderRows {
  private readonly store: ChatStoreService;
  private readonly usage: UsageFormatterService;
  private readonly platform: string;
  private readonly now: () => number;

  public constructor(store: ChatStoreService, usage: UsageFormatterService, platform: string = navigator.platform,
    now: () => number = () => Date.now()) {
    this.store = store;
    this.usage = usage;
    this.platform = platform;
    this.now = now;
  }

  public groupOf(kind: string, providers: readonly Provider[]): ProviderGroup {
    const name = this.kindNameOf(kind);
    const installation = this.store.installations().get(kind) ?? null;
    const rows = providers.map((t, i) => this.rowOf(t, installation, providers.slice(0, i)));
    return new ProviderGroup(kind, name, rows, installation);
  }

  public foundRowOf(profile: DiscoveredProfile, isChecking: boolean): ProviderFoundRow {
    const isWaiting = isChecking && profile.authStatus === AuthStatus.Unknown;
    const status = Resources.providerStatusLabels[profile.authStatus];
    const known = ProviderIdentity.describeAccount(profile.authStatus, profile.identity);
    const isUnchecked = Object.isNull(known) && profile.authStatus === AuthStatus.Unknown;
    const account = isWaiting ? String.empty : known ?? (isUnchecked ? ProtocolResources.accountNotReported : status);
    const state = isWaiting ? String.empty : isUnchecked ? Resources.checksWhenAdded : status;
    const detail = [account, profile.identity?.organization ?? "", Resources.formatProfileFolder(profile.profileDir)].filter(t => !String.isNullOrWhitespace(t))
      .join(Resources.titleSeparator);
    const plan = ProviderRows.planTagOf(profile.kind, profile.identity?.plan);
    return new ProviderFoundRow(profile, status, state, Resources.providerStatusDots[profile.authStatus], account, detail, Object.isNull(known),
      plan === Resources.noPlanTag ? null : plan);
  }

  public kindsInOrder(kinds: readonly string[]): string[] {
    const listed = this.store.kinds().map(t => t.id);
    const rankOf = (kind: string): number => {
      const fixed = Resources.providerKindOrder.indexOf(kind);
      const shown = listed.indexOf(kind);
      return fixed >= 0 ? fixed : shown >= 0 ? Resources.providerKindOrder.length + shown : Number.MAX_SAFE_INTEGER;
    };
    return [...NameOrder.sort([...new Set(kinds)], t => t)].sort((a, b) => rankOf(a) - rankOf(b));
  }

  public kindNameOf(kind: string): string {
    return this.store.kinds().find(t => t.id === kind)?.displayName ?? kind;
  }

  private rowOf(provider: Provider, kindInstallation: ProviderKindInstallation | null, earlier: readonly Provider[]): ProviderRow {
    const id = provider.id;
    const installation = Object.isNull(provider.binaryPath) ? kindInstallation : null;
    if (this.store.isRetiredKind(provider.kind))
      return this.noted(provider, Resources.unsupportedProviderLabel, Resources.quietStatusDot, false, Resources.unsupportedProviderHint);
    if (!provider.enabled)
      return this.noted(provider, Resources.disabledProviderLabel, Resources.quietStatusDot, false, Resources.disabledProviderHint);
    if (installation?.state === ProviderKindInstallState.Unavailable)
      return this.noted(provider, Resources.notInstalledLabel, Resources.failedStatusDot, true, null, installation.reason!);
    if (installation?.state === ProviderKindInstallState.NotInstalled)
      return Object.isNull(installation.reason)
        ? this.noted(provider, Resources.notInstalledLabel, Resources.quietStatusDot, false, null)
        : this.noted(provider, Resources.notInstalledLabel, Resources.failedStatusDot, true, null, installation.reason);
    if (installation?.state === ProviderKindInstallState.Installing && Object.isNull(installation.version))
      return this.noted(provider, Resources.notInstalledLabel, Resources.quietStatusDot, false, null);
    if (this.store.installChecks().has(id))
      return this.noted(provider, Resources.checkingLabel, Resources.quietStatusDot, false, null);
    if (this.store.terminalSignOuts().has(id))
      return this.live(provider, Resources.signingOutLabel, Resources.quietStatusDot,
        this.store.kinds().some(t => t.id === provider.kind && t.signOutEndsWithCommand) ? Resources.terminalSigningOutCommandHint : Resources.terminalSigningOutHint,
        Resources.formatLiveStatus(provider.label, Resources.signingOutLabel), Resources.signingOutLabel, null);
    if (this.store.terminalSignIns().has(id))
      return this.live(provider, Resources.signingInLabel, Resources.liveStatusDot,
        Resources.terminalSigningInHints.get(provider.kind) ?? Resources.terminalSigningInHint, Resources.formatLiveStatus(provider.label, Resources.signingInLabel),
        Resources.signingInTerminalNote, this.store.signInCommands().get(id) ?? null);
    if (this.store.signingIn().has(id))
      return this.live(provider, Resources.signingInLabel, Resources.liveStatusDot, Resources.signingInHint,
        Resources.formatLiveStatus(provider.label, Resources.signingInLabel), Resources.signingInBrowserNote, null);
    const status = Resources.providerStatusLabels[provider.authStatus];
    const dot = Resources.providerStatusDots[provider.authStatus];
    const error = provider.lastError ?? installation?.reason ?? null;
    const account = ProviderIdentity.describeAccount(provider.authStatus, provider.identity);
    if (!Object.isNull(provider.lastError) && Resources.checkErrorStatuses.includes(provider.authStatus))
      return this.erred(provider, Resources.providerStatusLabels[AuthStatus.Error], Resources.failedStatusDot, provider.lastError);
    if (!Object.isNull(error))
      return this.erred(provider, status, dot, error);
    const unfinished = this.store.unfinishedSignIns().get(id);
    if (!Object.isUndefined(unfinished) && provider.authStatus !== AuthStatus.LoggedIn)
      return this.erred(provider, status, Resources.failedStatusDot, Resources.formatSignInUnfinished(unfinished));
    if (provider.authStatus === AuthStatus.Expired)
      return this.row(provider, status, dot, account ?? "", false, false, false, null, null, null, status);
    if (Resources.signInAgainStatuses.includes(provider.authStatus))
      return this.erred(provider, status, dot, status);
    if (!Object.isNull(provider.serverAddress))
      return this.row(provider, status, dot, Resources.formatServerAddress(provider.serverAddress), false, false, false, null, null, null,
        ProviderRows.unencryptedWarningOf(provider));
    if (Object.isNull(account))
      return this.noted(provider, status, dot, dot !== Resources.quietStatusDot, null);
    const usedUp = this.store.planUsagesOf(provider.kind, provider.id).map(t => this.usage.usedUpNote(t, this.store.limitPoolNameOf(t.kind, t.pool)))
      .filter(t => !Object.isNull(t));
    if (usedUp.length > 0)
      return this.row(provider, status, Resources.warningStatusDot, account, false, false, false, null, null, null, usedUp.join(Resources.titleSeparator));
    const key = ProviderRows.accountKey(provider.identity);
    const same = earlier.find(t => !Object.isNull(key) && ProviderRows.accountKey(t.identity) === key)?.label ?? null;
    return this.row(provider, status, dot, account, false, false, false, null, null, same, null);
  }

  private noted(provider: Provider, status: string, dot: string, isFailed: boolean, hint: string | null, note: string = status): ProviderRow {
    return this.row(provider, status, dot, note, true, isFailed, false, null, hint, null, null);
  }

  private erred(provider: Provider, status: string, dot: string, note: string): ProviderRow {
    return this.row(provider, status, dot, note, true, true, true, null, null, null, ProviderRows.unencryptedWarningOf(provider));
  }

  private live(provider: Provider, status: string, dot: string, hint: string, announcement: string, note: string, command: string | null): ProviderRow {
    return this.row(provider, status, dot, note, true, false, false, announcement, hint, null, null, command);
  }

  private row(provider: Provider, status: string, dot: string, account: string, isNote: boolean, isFailed: boolean, isError: boolean,
    announcement: string | null, hint: string | null, sameAccountAs: string | null, warning: string | null, command: string | null = null): ProviderRow {
    const plans = provider.enabled ? this.store.planUsagesOf(provider.kind, provider.id) : [];
    const known = isNote ? ProviderIdentity.describeAccount(provider.authStatus, provider.identity) ?? "" : "";
    const runs = provider.binaryPath ?? this.store.installations().get(provider.kind)?.foundPath ?? null;
    const detail = [hint ?? account, known, provider.identity?.organization ?? "", ...plans.flatMap(t => this.usage.otherLines(t, this.store.limitPoolNameOf(t.kind, t.pool))),
      Resources.formatProfileFolder(provider.profileDir), Object.isNull(runs) ? "" : Resources.formatBinaryPath(runs)]
      .filter(t => !String.isNullOrWhitespace(t)).join(Resources.titleSeparator);
    const tag = ProviderRows.planTagOf(provider.kind, ProviderRows.planOf(provider.identity, plans.at(0) ?? null));
    const limits = plans.flatMap(t => this.usage.limitsOf(t, this.store.limitPoolNameOf(t.kind, t.pool)));
    const limitsNote = plans.length === 0 || limits.length > 0 ? null : Resources.formatNoLimits(this.kindNameOf(provider.kind));
    const apiKey = Object.isNull(provider.apiKeyId) ? null
      : Resources.formatProviderApiKeyInUse(this.store.apiKeys()?.find(t => t.id === provider.apiKeyId)?.label ?? null, this.usesKeyHelper(provider),
        this.usesKeyHelper(provider) && !this.platform.startsWith(Resources.windowsPlatformPrefix));
    return new ProviderRow(provider, status, dot, account, detail, isNote, isFailed, isError, announcement, sameAccountAs, tag, limits, limitsNote, warning,
      command, apiKey, provider.authStatus === AuthStatus.LoggedIn ? this.resetOf(provider, plans) : null);
  }

  private resetOf(provider: Provider, plans: readonly PlanUsage[]): ResetOffer | null {
    const now = this.now();
    for (const plan of plans) {
      const resets = plan.resets?.leftAt(now) ?? null;
      if (!Object.isNull(resets))
        return this.offerOf(provider, plan, resets, now);
    }
    return null;
  }

  private offerOf(provider: Provider, plan: PlanUsage, resets: UsageResets, now: number): ResetOffer {
    const text = this.usage.resetsLine(resets, now);
    const known = resets.known.map(t => new ResetChoice(provider, t.id, this.usage.resetName(t, now), this.usage.resetQuestion(plan, t, now), t.description));
    const next = known[0] ?? new ResetChoice(provider, null, text, this.usage.unnamedResetQuestion(plan, resets.available));
    if (resets.available === 1 || known.length === 0)
      return new ResetOffer(text, next);
    const more = resets.available - known.length;
    return new ResetOffer(text, resets.differ ? null : next, known, more === 0 ? null : Resources.formatMoreResets(more, this.kindNameOf(provider.kind)));
  }

  private usesKeyHelper(provider: Provider): boolean {
    if (provider.kind !== Resources.claudeKind || !Object.isNull(provider.serverAddress))
      return false;
    return this.platform.startsWith(Resources.windowsPlatformPrefix) || !ClaudeKeyGate.readsDescriptor(provider.harnessVersion);
  }

  private static planOf(identity: ProviderIdentity | null, usage: PlanUsage | null): string | null {
    const named = identity?.plan ?? "";
    return String.isNullOrWhitespace(named) ? usage?.plan ?? null : named;
  }

  private static planTagOf(kind: string, plan: string | null | undefined): string {
    const code = plan ?? "";
    return String.isNullOrWhitespace(code) ? Resources.noPlanTag : ProviderRows.planName(kind, code);
  }

  private static unencryptedWarningOf(provider: Provider): string | null {
    return provider.sendsUnencrypted ? Resources.unencryptedServerWarning : null;
  }

  private static accountKey(identity: ProviderIdentity | null): string | null {
    const key = (identity?.email ?? identity?.userName ?? "").trim().toLowerCase();
    return key.length === 0 ? null : key;
  }

  private static planName(kind: string, plan: string): string {
    const named = Resources.planNames.get(kind)?.get(plan);
    if (!Object.isUndefined(named))
      return named;
    return Resources.upperCasePattern.test(plan) ? plan
      : plan.split(Resources.planCodeSeparator).map(t => `${t.charAt(0).toUpperCase()}${t.slice(1)}`).join(Resources.planWordSeparator);
  }
}
