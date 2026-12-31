/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Automation } from "@noldova/teamrun.protocol";

import type { AutomationSection } from "../enums/automation-section";

export class AutomationGroup {
  public readonly section: AutomationSection;
  public readonly label: string;
  public readonly automations: readonly Automation[];
  public readonly isSignedOut: boolean;

  public constructor(section: AutomationSection, label: string, automations: readonly Automation[], isSignedOut: boolean) {
    this.section = section;
    this.label = label;
    this.automations = automations;
    this.isSignedOut = isSignedOut;
  }
}
