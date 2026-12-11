/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { IProviderApiKeys } from "@noldova/teamrun.core";
import { ApiKeyVendor, type Provider } from "@noldova/teamrun.protocol";

export class NamedApiKeys implements IProviderApiKeys {
  public readonly unreadable: Set<string> = new Set();
  public readonly vendors: Map<string, ApiKeyVendor> = new Map();
  public readonly unlabeled: Set<string> = new Set();
  public readonly blank: Set<string> = new Set();
  public reads: number = 0;

  public static valueOf(apiKeyId: string): string {
    return `placeholder-${apiKeyId}`;
  }

  public readAsync(provider: Provider): Promise<string | null> {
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
    return Promise.resolve(Object.isNull(provider.apiKeyId) ? null : `label-${provider.apiKeyId}`);
  }

  public readVendorAsync(provider: Provider): Promise<ApiKeyVendor | null> {
    return Promise.resolve(Object.isNull(provider.apiKeyId) ? null : this.vendors.get(provider.apiKeyId) ?? ApiKeyVendor.Anthropic);
  }
}
