/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITurnListener } from "@noldova/teamrun.core";

export interface ISharedTurnOptions {
  readonly mode?: string | null;
  readonly planFirst?: boolean;
  readonly resume?: string | null;
  readonly key?: string;
  readonly token?: string;
  readonly keys?: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
  readonly isolated?: boolean;
  readonly providerless?: boolean;
  readonly listener?: ITurnListener;
}
