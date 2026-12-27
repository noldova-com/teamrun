/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AuthStatus, type Provider, type ProviderIdentity } from "@noldova/teamrun.protocol";

export class ProviderAccounts {
  private readonly identities: Map<string, ProviderIdentity> = new Map();
  private readonly listeners: ((provider: Provider) => void)[] = [];

  public onChanged(listener: (provider: Provider) => void): void {
    this.listeners.push(listener);
  }

  public isChange(before: Provider, after: Provider): boolean {
    if (before.profileDir !== after.profileDir || before.apiKeyId !== after.apiKeyId || before.serverAddress !== after.serverAddress)
      return true;
    if (after.authStatus === AuthStatus.LoggedOut)
      return before.authStatus !== AuthStatus.LoggedOut;
    const known = this.identityOf(before);
    return !Object.isNull(known) && !Object.isNull(after.identity) && ProviderAccounts.isOther(known, after.identity);
  }

  public settle(before: Provider, after: Provider): void {
    const isChange = this.isChange(before, after);
    const identity = after.identity ?? (isChange ? null : this.identityOf(before));
    if (Object.isNull(identity))
      this.identities.delete(after.id);
    else
      this.identities.set(after.id, identity);
    if (isChange)
      for (const listener of this.listeners)
        listener(after);
  }

  private identityOf(provider: Provider): ProviderIdentity | null {
    return provider.identity ?? this.identities.get(provider.id) ?? null;
  }

  private static isOther(known: ProviderIdentity, now: ProviderIdentity): boolean {
    return ProviderAccounts.differs(known.account, now.account) || ProviderAccounts.differs(known.organization, now.organization)
      || ProviderAccounts.differs(known.plan, now.plan)
      || (Object.isUndefined(known.account) || Object.isUndefined(now.account)) && ProviderAccounts.differs(known.authMethod, now.authMethod);
  }

  private static differs(known: string | undefined, now: string | undefined): boolean {
    return !Object.isUndefined(known) && !Object.isUndefined(now) && known !== now;
  }
}
