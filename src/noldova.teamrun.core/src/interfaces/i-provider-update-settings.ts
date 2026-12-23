/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProviderUpdateChoice } from "../enums/provider-update-choice.js";

export interface IProviderUpdateSettings {
  readonly choice: ProviderUpdateChoice;
  readonly allowsUnasked: boolean;

  onChanged(listener: () => void): void;
}
