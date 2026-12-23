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
      ...OrderedSteps.runs(3, "Check the build", 2)]),
    new WaitingGapCase("a running reply's text", 1, false, false, [...OrderedSteps.ran(0, "Check the guide", 1), ...OrderedSteps.ran(2, "Check the links", 1),
      OrderedSteps.said(4, "The guide is right.", 2)],
      "nol-teamrun-history-message .nol-markdown-paragraph")
  ];

  public constructor(public readonly name: string, public readonly count: number, public readonly onlyLast: boolean, public readonly opened: boolean,
    public readonly details: readonly MessageDetail[], public readonly last: string) {
  }

  private static folded(count: number): WaitingGapCase {
    return new WaitingGapCase("the running step of a folded reply", count, true, false, WaitingGapCase.steps(), ".activity-step-title");
  }

  private static opened(count: number): WaitingGapCase {
    return new WaitingGapCase("the last step of an opened reply", count, true, true, WaitingGapCase.steps(), ".call-title");
  }

  private static onStep(name: string, details: readonly MessageDetail[]): WaitingGapCase {
    return new WaitingGapCase(name, 1, false, false, details, ".activity-step-title");
  }

  private static steps(): readonly MessageDetail[] {
    return [...OrderedSteps.ran(0, "Check the guide", 1), ...OrderedSteps.runs(2, "Check the build", 2)];
  }
}
