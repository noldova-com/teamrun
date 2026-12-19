/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { StepsMember } from "../../../fixtures/steps-member.fixture";
import { StepsTable } from "../../../fixtures/steps-table.fixture";

describe("HistoryComponent with three replies in a group, in each place, part 4 of 4", () => {
  StepsTable.check(StepsMember.basic.flatMap(first => StepsMember.basic.flatMap(second =>
    [...StepsMember.checked, ...StepsMember.asking, ...StepsMember.running.filter(t => t.hasSteps && t.hasText && !t.isOther && !t.isLate)].map(last => [first, second, last]))), 4, 4);
});
