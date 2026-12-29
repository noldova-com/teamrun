/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export enum AutomationRunState {
  Working = "Working",
  WaitsForPerson = "WaitsForPerson",
  Done = "Done",
  Failed = "Failed",
  Stopped = "Stopped",
  Skipped = "Skipped",
  Missed = "Missed"
}
