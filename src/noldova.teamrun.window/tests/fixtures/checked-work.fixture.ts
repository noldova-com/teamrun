/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CheckedPoint, CheckedRun, CheckedRunState, WorkCheck, WorkCheckState } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class CheckedWork {
  public static readonly done: WorkCheck = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
  public static readonly all: readonly CheckedWork[] = [
    new CheckedWork("none", null),
    new CheckedWork("no fault", CheckedWork.done),
    new CheckedWork("running", CheckedWork.done.with({ state: WorkCheckState.Running, step: "Reading the change" })),
    new CheckedWork("accepted", CheckedWork.done.with({ state: WorkCheckState.Accepted })),
    new CheckedWork("everything", CheckedWork.done.with({
      what: "The cart keeps its items.", why: "They were lost on a restart.", files: 2, added: 14, removed: 3, found: 3,
      points: [new CheckedPoint("The total is lost at zero.", null, "src/cart.ts", 12), new CheckedPoint("The name is cut.", "It is meant to be.", null, null)],
      runs: [new CheckedRun("Build passed.", CheckedRunState.Passed, ""),
        new CheckedRun("The tests failed.", CheckedRunState.Failed, "cart.test.ts: 1 failed")],
      unsure: ["Should an empty cart stay?"], limits: ["Ben didn't see the text of big.csv."], changedSince: ["a.ts", "b.ts", "c.ts", "d.ts"]
    }))
  ];

  public readonly name: string;
  public readonly work: WorkCheck | null;

  private constructor(name: string, work: WorkCheck | null) {
    this.name = name;
    this.work = work;
  }
}
