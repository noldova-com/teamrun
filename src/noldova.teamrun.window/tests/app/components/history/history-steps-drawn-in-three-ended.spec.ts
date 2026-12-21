/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "../../../fixtures/required.fixture";
import { StepsMember } from "../../../fixtures/steps-member.fixture";
import { StepsTable } from "../../../fixtures/steps-table.fixture";

describe("HistoryComponent with three replies drawn, the last two completed or failed in each place", () => {
  const done = Required.of(StepsMember.basic[0]);
  const failed = StepsMember.ended.filter(t => t.hasError);

  StepsTable.check([
    ...StepsMember.basic.flatMap(second => [...StepsMember.basic, ...failed].map(last => [done, second, last])),
    ...failed.map(second => [done, second, done])
  ]);
});
