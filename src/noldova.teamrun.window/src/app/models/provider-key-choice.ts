/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SelectOption } from "@noldova/ui.components.angular";

export class ProviderKeyChoice {
  public readonly options: readonly SelectOption[];
  public readonly hint: string;

  public constructor(options: readonly SelectOption[], hint: string) {
    this.options = options;
    this.hint = hint;
  }
}
