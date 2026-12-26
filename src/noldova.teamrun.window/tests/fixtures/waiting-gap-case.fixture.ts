/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

import { OrderedSteps } from "./ordered-steps.fixture";

export class WaitingGapCase {
  public static readonly all: readonly WaitingGapCase[] = [
    WaitingGapCase.folded(1),
    WaitingGapCase.folded(2),
    WaitingGapCase.opened(1),
    WaitingGapCase.opened(2),
    WaitingGapCase.onStep("the running step of a reply that shows every text", WaitingGapCase.steps()),
    WaitingGapCase.onStep("a running step after a text", [OrderedSteps.said(0, "The guide is right.", 1), ...OrderedSteps.ran(1, "Check the links", 2),
      ...OrderedSteps.ran(3, "Check the map", 2), ...OrderedSteps.runs(5, "Check the build", 2)]),
    new WaitingGapCase("a running reply's text", 1, false, false, [...OrderedSteps.ran(0, "Check the guide", 1), ...OrderedSteps.ran(2, "Check the links", 1),
      OrderedSteps.said(4, "The guide is right.", 2)],
      "nol-teamrun-history-message .nol-markdown-paragraph")
  ];
  public static readonly withNoneToo: readonly WaitingGapCase[] = WaitingGapCase.all.flatMap(t => t.count === 1 ? [t.holding(0), t] : [t]);
  public static readonly afterRead: readonly WaitingGapCase[] = [
    WaitingGapCase.reading("a text", false, [...OrderedSteps.ran(0, "Check the guide", 1), OrderedSteps.said(2, "The guide is right.", 2)]),
    WaitingGapCase.reading("its steps", false, WaitingGapCase.twoSteps()),
    WaitingGapCase.reading("its opened steps", true, WaitingGapCase.twoSteps())
  ];

  public constructor(public readonly name: string, public readonly count: number, public readonly onlyLast: boolean, public readonly opened: boolean,
    public readonly details: readonly MessageDetail[], public readonly last: string) {
  }

  public holding(count: number): WaitingGapCase {
    return new WaitingGapCase(this.name, count, this.onlyLast, this.opened, this.details, this.last);
  }

  private static folded(count: number): WaitingGapCase {
    return new WaitingGapCase("the running step of a folded reply", count, true, false, WaitingGapCase.steps(), ".activity-step-title");
  }

  private static opened(count: number): WaitingGapCase {
    return new WaitingGapCase("the last step of an opened reply", count, true, true, WaitingGapCase.steps(), ".activity-step-title");
  }

  private static onStep(name: string, details: readonly MessageDetail[]): WaitingGapCase {
    return new WaitingGapCase(name, 1, false, false, details, ".activity-step-title");
  }

  private static steps(): readonly MessageDetail[] {
    return [...WaitingGapCase.twoSteps(), ...OrderedSteps.runs(4, "Check the build", 2)];
  }

  private static twoSteps(): readonly MessageDetail[] {
    return [...OrderedSteps.ran(0, "Check the guide", 1), ...OrderedSteps.ran(2, "Check the links", 2)];
  }

  private static reading(name: string, opened: boolean, before: readonly MessageDetail[]): WaitingGapCase {
    return new WaitingGapCase(name, 0, false, opened, [...before, ...OrderedSteps.ran(4, "Check the map", 4), ...OrderedSteps.ran(6, "Check the names", 4),
      ...OrderedSteps.runs(8, "Check the build", 4)], ".activity-step-title");
  }
}
