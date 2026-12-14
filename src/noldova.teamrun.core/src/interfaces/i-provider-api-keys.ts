/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ApiKeyVendor, Provider } from "@noldova/teamrun.protocol";

import type { RemovedApiKeyDigest } from "../models/removed-api-key-digest.js";

export interface IProviderApiKeys {
  readAsync(provider: Provider): Promise<string | null>;
  readCurrentAsync(provider: Provider): Promise<string | null>;
  readLabelAsync(provider: Provider): Promise<string | null>;
  readVendorAsync(provider: Provider): Promise<ApiKeyVendor | null>;
  readVendorKeysAsync(vendor: ApiKeyVendor): Promise<readonly string[]>;
  readRemovedDigestsAsync(vendor: ApiKeyVendor): Promise<readonly RemovedApiKeyDigest[]>;
}
