/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TurnMemory } from "@noldova/teamrun.core";
import type { Provider, RequestedSettings } from "@noldova/teamrun.protocol";

export interface ILaunchChange {
  readonly provider?: Provider;
  readonly workingDirectory?: string;
  readonly requested?: RequestedSettings;
  readonly instructions?: string;
  readonly environment?: Readonly<Record<string, string>>;
  readonly servers?: readonly string[];
  readonly value?: string;
  readonly scratchDirectory?: string;
  readonly extraDirectories?: readonly string[];
  readonly memory?: TurnMemory;
}
