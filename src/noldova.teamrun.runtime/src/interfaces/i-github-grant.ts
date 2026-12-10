/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The GitHub module's answer while signed in: the token its sign-in holds and the account's login.
export interface IGitHubGrant {
  readonly token: string;
  readonly login: string;
}
