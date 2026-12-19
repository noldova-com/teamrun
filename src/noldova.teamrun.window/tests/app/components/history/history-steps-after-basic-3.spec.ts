/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { StepsMember } from "../../../fixtures/steps-member.fixture";
import { StepsTable } from "../../../fixtures/steps-table.fixture";

describe("HistoryComponent with two replies in a group, the first a completed one in each place, part 3 of 3", () => {
  StepsTable.check(StepsMember.basic.flatMap(first => StepsMember.all.map(last => [first, last])), 3, 3);
});
