/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { StepsMember } from "../../../fixtures/steps-member.fixture";
import { StepsTable } from "../../../fixtures/steps-table.fixture";

describe("HistoryComponent with two replies in a group, the first one of every other kind in each place", () => {
  StepsTable.check(StepsMember.ended.filter(t => !StepsMember.basic.includes(t)).flatMap(first => StepsMember.basic.map(last => [first, last])));
});
