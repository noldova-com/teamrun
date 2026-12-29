/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RequestedSettings } from "@noldova/teamrun.protocol";

export class NextSettings {
  public readonly providerId: string | null;
  public readonly requested: RequestedSettings;
  public readonly carriesSession: boolean;
  public readonly holdsChosen: boolean;

  public constructor(providerId: string | null, requested: RequestedSettings, carriesSession: boolean = false, holdsChosen: boolean = false) {
    this.providerId = providerId;
    this.requested = requested;
    this.carriesSession = carriesSession;
    this.holdsChosen = holdsChosen;
  }
}
