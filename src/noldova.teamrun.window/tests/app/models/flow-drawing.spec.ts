/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationFlowStage } from "../../../src/app/enums/organization-flow-stage";
import { FlowBox } from "../../../src/app/models/flow-box";
import { FlowDrawing } from "../../../src/app/models/flow-drawing";
import { FlowPoint } from "../../../src/app/models/flow-point";
import { FlowRoute } from "../../../src/app/models/flow-route";
import { OrganizationFlow } from "../../../src/app/models/organization-flow";

describe("FlowDrawing", () => {
  const route = new FlowRoute([new FlowPoint(0, 0), new FlowPoint(10, 5)], new FlowBox(8, 2, 20, 10));
  const writing = new FlowDrawing(new OrganizationFlow("f1", "a", "b", OrganizationFlowStage.Writing), route);
  const arrived = new FlowDrawing(new OrganizationFlow("f1", "a", "b", OrganizationFlowStage.Arrived), route);

  it("moves along its route's path, keyed by its flow, stage, path and target box", () => {
    expect([writing.offsetPath, writing.key]).toEqual(['path("M 0 0 L 10 5")', "f1 Writing M 0 0 L 10 5 8 2 20 10"]);
  });

  it("is the same set only with the same drawings in the same order", () => {
    const again = [new FlowDrawing(new OrganizationFlow("f1", "a", "b", OrganizationFlowStage.Writing), route),
      new FlowDrawing(new OrganizationFlow("f1", "a", "b", OrganizationFlowStage.Arrived), route)];
    const moved = new FlowDrawing(writing.flow, new FlowRoute(route.points, new FlowBox(9, 2, 20, 10)));

    expect([FlowDrawing.sameAll([writing, arrived], again), FlowDrawing.sameAll([writing, arrived], [arrived, writing]), FlowDrawing.sameAll([writing], [moved]),
      FlowDrawing.sameAll([writing], [])]).toEqual([true, false, false, false]);
  });
});
