/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IOpeningSight } from "./i-opening-sight.ts";

declare global {
  interface Window {
    __opening: Promise<IOpeningSight>;
  }
}

export interface IOpeningWatch {
  readonly mark: string;
  readonly event: string;
  readonly limit: number;
  readonly quiet: number;
}
