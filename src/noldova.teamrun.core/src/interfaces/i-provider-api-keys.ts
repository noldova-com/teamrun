/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ApiKeyVendor, Provider } from "@noldova/teamrun.protocol";

export interface IProviderApiKeys {
  readAsync(provider: Provider): Promise<string | null>;
  readLabelAsync(provider: Provider): Promise<string | null>;
  readVendorKeysAsync(vendor: ApiKeyVendor): Promise<readonly string[]>;
}
