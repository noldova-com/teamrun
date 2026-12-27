/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITurnListener, TurnTools } from "@noldova/teamrun.core";
import type { SharedMcpServerDefinition } from "@noldova/teamrun.protocol";

export interface ISharedTurnOptions {
  readonly mode?: string | null;
  readonly planFirst?: boolean;
  readonly resume?: string | null;
  readonly freshPrompt?: string;
  readonly key?: string;
  readonly token?: string;
  readonly keys?: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
  readonly isolated?: boolean;
  readonly providerless?: boolean;
  readonly listener?: ITurnListener;
  readonly tools?: TurnTools;
  readonly plannedServers?: readonly SharedMcpServerDefinition[];
  readonly onSelecting?: () => Promise<void>;
}
