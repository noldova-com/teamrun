/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The GitHub module's answer when it can't give a token: why, in words the person can act on.
export interface IGitHubRefusal {
  readonly reason: string;
}
