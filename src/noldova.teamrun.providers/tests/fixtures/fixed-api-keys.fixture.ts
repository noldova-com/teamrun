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

export class FixedApiKeys implements IProviderApiKeys {
  public static readonly value: string = "placeholder-value-not-a-key";
  public static readonly label: string = "Work key";
  public readonly failure: Error | null;
  public stored: string | null;
  public beforeRead: (() => Promise<void>) | null = null;
  public readonly vendorsRead: ApiKeyVendor[] = [];
  public readonly removedDigests: RemovedApiKeyDigest[] = [];

  public constructor(failure: Error | null = null, stored: string | null = FixedApiKeys.value) {
    this.failure = failure;
    this.stored = stored;
  }

  public async readAsync(provider: Provider): Promise<string | null> {
    if (Object.isNull(provider.apiKeyId))
      return null;
    if (!Object.isNull(this.beforeRead))
      await this.beforeRead();
    if (!Object.isNull(this.failure))
      throw this.failure;
    return this.stored;
  }

  public readCurrentAsync(provider: Provider): Promise<string | null> {
    return provider.enabled ? this.readAsync(provider) : Promise.resolve(null);
  }

  public readLabelAsync(provider: Provider): Promise<string | null> {
    return Promise.resolve(Object.isNull(provider.apiKeyId) ? null : FixedApiKeys.label);
  }

  public readVendorAsync(provider: Provider): Promise<ApiKeyVendor | null> {
    return Promise.resolve(Object.isNull(provider.apiKeyId) ? null : ApiKeyVendor.Anthropic);
  }

  public async readVendorKeysAsync(vendor: ApiKeyVendor): Promise<readonly string[]> {
    this.vendorsRead.push(vendor);
    await Promise.resolve();
    if (!Object.isNull(this.failure))
      throw this.failure;
    return Object.isNull(this.stored) ? [] : [this.stored];
  }

  public readRemovedDigestsAsync(vendor: ApiKeyVendor): Promise<readonly RemovedApiKeyDigest[]> {
    return Promise.resolve(this.removedDigests.filter(t => t.vendor === vendor));
  }
}
