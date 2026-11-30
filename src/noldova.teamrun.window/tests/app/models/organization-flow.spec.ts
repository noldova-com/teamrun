/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationFlowStage } from "../../../src/app/enums/organization-flow-stage";
import { OrganizationFlow } from "../../../src/app/models/organization-flow";

describe("OrganizationFlow", () => {
  it("moves only while it is being written or sent", () => {
    const stages = [OrganizationFlowStage.Writing, OrganizationFlowStage.Sent, OrganizationFlowStage.Arrived, OrganizationFlowStage.Abandoned];

    expect(stages.map(t => new OrganizationFlow("f1", "a", "b", t).isMoving)).toEqual([true, true, false, false]);
  });

  it("keeps its id and ends in a new flow at another stage, leaving itself as it was", () => {
    const flow = new OrganizationFlow("f1", "from", "to", OrganizationFlowStage.Writing);

    const arrived = flow.withStage(OrganizationFlowStage.Arrived);

    expect([arrived.id, arrived.fromKey, arrived.toKey, arrived.stage]).toEqual(["f1", "from", "to", OrganizationFlowStage.Arrived]);
    expect(flow.stage).toBe(OrganizationFlowStage.Writing);
  });
});
