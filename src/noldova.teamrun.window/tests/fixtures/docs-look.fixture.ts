/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ThemeMode } from "@noldova/ui.components.angular";

export class DocsLook {
  public readonly mode: ThemeMode;
  public readonly scheme: string;
  public readonly suffix: string;

  public constructor(mode: ThemeMode, scheme: string, suffix: string) {
    this.mode = mode;
    this.scheme = scheme;
    this.suffix = suffix;
  }
}
