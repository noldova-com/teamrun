/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { ArgumentException } from "@noldova/context.exceptions";
import { ServiceException } from "@noldova/teamrun.services";
import { ErrorCode, type Provider, type ProviderModelList } from "@noldova/teamrun.protocol";

import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { IProviderTool } from "../../interfaces/i-provider-tool.js";
import { Resources } from "../../resources.js";
import { ProviderUseGate } from "./provider-use-gate.js";

export class ProviderKindRegistry {
  private readonly adapters: Map<string, IProviderAdapter> = new Map();
  private readonly toolsByKind: Map<string, IProviderTool> = new Map();
  private readonly refreshes: Map<string, Promise<boolean>> = new Map();
  private readonly changeListeners: Set<() => void> = new Set();
  private readonly accounts: Map<string, number> = new Map();

  public keepCatalogAsync: ((provider: Provider, list: ProviderModelList, isolated?: boolean, account?: number) => Promise<void>) | null = null;
  public savedLackingAsync: ((providers: readonly Provider[], model: string, transaction?: SqlTransaction) => Promise<readonly string[]>) | null = null;

  public async catalogAsync(adapter: IProviderAdapter, provider: Provider | null, read: () => Promise<ProviderModelList>,
    signal: AbortSignal | null = null): Promise<ProviderModelList> {
    return Object.isNull(provider) ? this.usingAsync(adapter, read, signal) : this.keepingAsync(provider, () => this.usingAsync(adapter, read, signal));
  }

  public async keepingAsync(provider: Provider, read: () => Promise<ProviderModelList>, isolated: boolean = false): Promise<ProviderModelList> {
    const account = this.accountOf(provider.id);
    const list = await read();
    await this.keepCatalogAsync?.(provider, list, isolated, account);
    return list;
  }

  public accountOf(providerId: string): number {
    return this.accounts.get(providerId) ?? 0;
  }

  public leaveAccount(provider: Provider): void {
    this.accounts.set(provider.id, this.accountOf(provider.id) + 1);
    this.adapters.get(provider.kind)?.leaveAccount?.(provider);
  }

  public readonly uses: ProviderUseGate = new ProviderUseGate();

  public register(adapter: IProviderAdapter, tool: IProviderTool | null = null): void {
    if (this.adapters.has(adapter.descriptor.id))
      throw new ArgumentException(Resources.formatKindAlreadyRegistered(adapter.descriptor.id), Resources.adapterParameterName);

    this.adapters.set(adapter.descriptor.id, adapter);
    if (!Object.isNull(tool))
      this.toolsByKind.set(adapter.descriptor.id, tool);
  }

  public async usingAsync<T>(adapter: IProviderAdapter, ask: () => Promise<T>, signal: AbortSignal | null = null): Promise<T> {
    const use = await this.uses.enterAsync(adapter.descriptor.id, signal ?? new AbortController().signal);
    try {
      return await ask();
    }
    finally {
      use[Symbol.dispose]();
    }
  }

  public unregister(kind: string): IProviderAdapter | null {
    const adapter = this.adapters.get(kind) ?? null;
    this.adapters.delete(kind);
    this.toolsByKind.delete(kind);
    return adapter;
  }

  public has(kind: string): boolean {
    return this.adapters.has(kind);
  }

  public get(kind: string): IProviderAdapter {
    const adapter = this.adapters.get(kind);
    if (Object.isUndefined(adapter))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatKindNotRegistered(kind), [kind]);

    return adapter;
  }

  public all(): readonly IProviderAdapter[] {
    return [...this.adapters.values()];
  }

  public tools(): readonly IProviderTool[] {
    return [...this.toolsByKind.values()];
  }

  public onDescriptorChanged(listener: () => void): void {
    this.changeListeners.add(listener);
  }

  public refreshDescriptorAsync(adapter: IProviderAdapter, fresh: boolean): Promise<boolean> {
    const kind = adapter.descriptor.id;
    const running = this.refreshes.get(kind);
    if (!Object.isUndefined(running) && !fresh)
      return running;
    const refresh = Object.isUndefined(running) ? this.rebuildAsync(adapter) : running.then(() => this.rebuildAsync(adapter), () => this.rebuildAsync(adapter));
    this.refreshes.set(kind, refresh);
    void refresh.catch(() => false).then(() => {
      if (this.refreshes.get(kind) === refresh)
        this.refreshes.delete(kind);
    });
    return refresh;
  }

  private async rebuildAsync(adapter: IProviderAdapter): Promise<boolean> {
    const before = JSON.stringify(adapter.descriptor.toJson());
    await adapter.refreshDescriptorAsync?.();
    const changed = JSON.stringify(adapter.descriptor.toJson()) !== before;
    if (changed)
      for (const listener of this.changeListeners)
        listener();
    return changed;
  }
}
