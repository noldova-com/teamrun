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

describe("HistoryComponent with two replies drawn, of every kind that ended, runs or waits", () => {
  const done = Required.of(StepsMember.basic[0]);

  StepsTable.check([
    ...StepsMember.ended.map(first => [first, done]),
    ...StepsMember.all.filter(t => !StepsMember.ended.includes(t)).map(last => [done, last])
  ]);
});
