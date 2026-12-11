/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReferenceState } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { WindowException } from "./window.exception";

export class PullRequestLookMissingException extends WindowException {
  public override readonly name: string = "PullRequestLookMissingException";
  public readonly state: ReferenceState;

  public constructor(state: ReferenceState) {
    super(Resources.formatPullRequestLookMissing(state));
    this.state = state;
  }
}
