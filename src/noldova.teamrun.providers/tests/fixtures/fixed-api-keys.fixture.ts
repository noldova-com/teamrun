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

export class FixedApiKeys implements IProviderApiKeys {
  public static readonly value: string = "placeholder-value-not-a-key";
  public static readonly label: string = "Work key";
  public readonly failure: Error | null;

  public constructor(failure: Error | null = null) {
    this.failure = failure;
  }

  public readAsync(provider: Provider): Promise<string | null> {
    if (Object.isNull(provider.apiKeyId))
      return Promise.resolve(null);
    return Object.isNull(this.failure) ? Promise.resolve(FixedApiKeys.value) : Promise.reject(this.failure);
  }

  public readLabelAsync(provider: Provider): Promise<string | null> {
    return Promise.resolve(Object.isNull(provider.apiKeyId) ? null : FixedApiKeys.label);
  }

  public readVendorAsync(provider: Provider): Promise<ApiKeyVendor | null> {
    return Promise.resolve(Object.isNull(provider.apiKeyId) ? null : ApiKeyVendor.Anthropic);
  }
}
