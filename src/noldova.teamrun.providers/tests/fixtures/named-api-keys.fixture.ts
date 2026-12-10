/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { IProviderApiKeys } from "@noldova/teamrun.core";
import type { ApiKeyVendor, Provider } from "@noldova/teamrun.protocol";

export class NamedApiKeys implements IProviderApiKeys {
  public readonly unreadable: Set<string> = new Set();
  public readonly vendors: ApiKeyVendor[] = [];
  public reads: number = 0;

  public static valueOf(apiKeyId: string): string {
    return `placeholder-${apiKeyId}`;
  }

  public readAsync(provider: Provider, vendor: ApiKeyVendor): Promise<string | null> {
    this.vendors.push(vendor);
    this.reads += 1;
    if (Object.isNull(provider.apiKeyId))
      return Promise.resolve(null);
    return this.unreadable.has(provider.apiKeyId) ? Promise.reject(new Error("The key can't be read.")) : Promise.resolve(NamedApiKeys.valueOf(provider.apiKeyId));
  }

  public readLabelAsync(provider: Provider): Promise<string | null> {
    return Promise.resolve(Object.isNull(provider.apiKeyId) ? null : `label-${provider.apiKeyId}`);
  }
}
