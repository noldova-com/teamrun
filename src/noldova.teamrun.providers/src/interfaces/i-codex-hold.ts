/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ObservedSettings } from "@noldova/teamrun.protocol";

import type { CodexToolGrant } from "../models/codex-tool-grant.js";

export interface ICodexHold {
  count: number;
  starts: number;
  reload: boolean;
  grants: CodexToolGrant[];
  token: string | null;
  sender: string | null;
  tools: readonly string[] | null;
  mode: string | null;
  model: string | null;
  effort: string | null;
  serviceTier: string | null | undefined;
  isSpeedChosen: boolean;
  cwd: string | null;
  isUnsure: boolean;
  isPolicyUnsure: boolean;
  observed: ObservedSettings;
  params: string | null;
  instructions: string | null;
  roots: readonly string[];
  results: string[];
}
