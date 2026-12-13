/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { IProviderApiKeys, RemovedApiKeyDigest } from "@noldova/teamrun.core";
import { ApiKeyVendor, type Provider } from "@noldova/teamrun.protocol";

import type { GateStep } from "./gate-step.fixture.js";

export class NamedApiKeys implements IProviderApiKeys {
  public readonly unreadable: Set<string> = new Set();
  public readonly vendors: Map<string, ApiKeyVendor> = new Map();
  public readonly unlabeled: Set<string> = new Set();
  public readonly blank: Set<string> = new Set();
  public readonly nameless: Set<string> = new Set();
  public reads: number = 0;
  public currentReads: number = 0;
  public plainReads: number = 0;
  public readonly changed: Set<string> = new Set();
  public beforeRead: (provider: Provider) => Promise<void> = () => Promise.resolve();
  public beforeVendor: (provider: Provider) => Promise<void> = () => Promise.resolve();
  public readonly vendorKeys: string[] = [];
  public readonly vendorsRead: ApiKeyVendor[] = [];
  public readonly removedDigests: RemovedApiKeyDigest[] = [];
  public vendorFailure: Error | null = null;
  public failingFrom: number = 0;
  public holding: GateStep | null = null;
  public held: number = 0;

  public static valueOf(apiKeyId: string): string {
    return `placeholder-${apiKeyId}`;
  }

  public readAsync(provider: Provider): Promise<string | null> {
    this.plainReads += 1;
    return this.readKeyAsync(provider);
  }

  public async readCurrentAsync(provider: Provider): Promise<string | null> {
    this.currentReads += 1;
    await this.beforeRead(provider);
    if (!provider.enabled || this.changed.has(provider.id))
      return null;
    return await this.readKeyAsync(provider);
  }

  private readKeyAsync(provider: Provider): Promise<string | null> {
    this.reads += 1;
    if (Object.isNull(provider.apiKeyId))
      return Promise.resolve(null);
    if (this.blank.has(provider.apiKeyId))
      return Promise.resolve(" ");
    return this.unreadable.has(provider.apiKeyId) ? Promise.reject(new Error("The key can't be read.")) : Promise.resolve(NamedApiKeys.valueOf(provider.apiKeyId));
  }

  public readLabelAsync(provider: Provider): Promise<string | null> {
    if (!Object.isNull(provider.apiKeyId) && this.unlabeled.has(provider.apiKeyId))
      return Promise.reject(new Error("The label can't be read."));
    return Promise.resolve(Object.isNull(provider.apiKeyId) || this.nameless.has(provider.apiKeyId) ? null : `label-${provider.apiKeyId}`);
  }

  public async readVendorKeysAsync(vendor: ApiKeyVendor): Promise<readonly string[]> {
    this.vendorsRead.push(vendor);
    const holding = this.holding;
    if (!Object.isNull(holding)) {
      this.held += 1;
      await holding.opened;
    }
    if (Object.isNull(this.vendorFailure) || this.vendorsRead.length <= this.failingFrom)
      return [...this.vendorKeys];
    throw this.vendorFailure;
  }

  public readRemovedDigestsAsync(vendor: ApiKeyVendor): Promise<readonly RemovedApiKeyDigest[]> {
    return Promise.resolve(this.removedDigests.filter(t => t.vendor === vendor));
  }

  public async readVendorAsync(provider: Provider): Promise<ApiKeyVendor | null> {
    await this.beforeVendor(provider);
    return Object.isNull(provider.apiKeyId) ? null : this.vendors.get(provider.apiKeyId) ?? ApiKeyVendor.Anthropic;
  }
}
