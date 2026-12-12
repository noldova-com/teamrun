/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { IProviderApiKeys, RemovedApiKeyDigest } from "@noldova/teamrun.core";
import type { ApiKeyVendor, Provider } from "@noldova/teamrun.protocol";

export class NamedApiKeys implements IProviderApiKeys {
  public readonly unreadable: Set<string> = new Set();
  public reads: number = 0;
  public readonly vendorKeys: string[] = [];
  public readonly vendorsRead: ApiKeyVendor[] = [];
  public readonly removedDigests: RemovedApiKeyDigest[] = [];
  public vendorFailure: Error | null = null;
  public failingFrom: number = 0;

  public static valueOf(apiKeyId: string): string {
    return `placeholder-${apiKeyId}`;
  }

  public readAsync(provider: Provider): Promise<string | null> {
    this.reads += 1;
    if (Object.isNull(provider.apiKeyId))
      return Promise.resolve(null);
    return this.unreadable.has(provider.apiKeyId) ? Promise.reject(new Error("The key can't be read.")) : Promise.resolve(NamedApiKeys.valueOf(provider.apiKeyId));
  }

  public readLabelAsync(provider: Provider): Promise<string | null> {
    return Promise.resolve(Object.isNull(provider.apiKeyId) ? null : `label-${provider.apiKeyId}`);
  }

  public readVendorKeysAsync(vendor: ApiKeyVendor): Promise<readonly string[]> {
    this.vendorsRead.push(vendor);
    if (Object.isNull(this.vendorFailure) || this.vendorsRead.length <= this.failingFrom)
      return Promise.resolve([...this.vendorKeys]);
    return Promise.reject(this.vendorFailure);
  }

  public readRemovedDigestsAsync(vendor: ApiKeyVendor): Promise<readonly RemovedApiKeyDigest[]> {
    return Promise.resolve(this.removedDigests.filter(t => t.vendor === vendor));
  }
}
