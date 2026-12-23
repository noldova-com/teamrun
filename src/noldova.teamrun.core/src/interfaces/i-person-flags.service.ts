/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message, PersonFlag, PersonFlagIdParams } from "@noldova/teamrun.protocol";

export interface IPersonFlagsService {
  listAsync(): Promise<readonly PersonFlag[]>;
  addAsync(reply: Message, line: string, suggestedAnswer?: string | null): Promise<PersonFlag>;
  removeAsync(reply: Message, flagId: string): Promise<void>;
  endAsync(params: PersonFlagIdParams): Promise<void>;
}
