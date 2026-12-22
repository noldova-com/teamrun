/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatScratchSize, ScratchRules, ScratchRulesResult, ScratchRulesRunParams } from "@noldova/teamrun.protocol";

export interface IScratchRulesService {
  readAsync(): Promise<ScratchRules>;
  saveAsync(rules: ScratchRules): Promise<ScratchRules>;
  planAsync(signal?: AbortSignal): Promise<readonly ChatScratchSize[]>;
  runAsync(params: ScratchRulesRunParams): Promise<ScratchRulesResult>;
}
