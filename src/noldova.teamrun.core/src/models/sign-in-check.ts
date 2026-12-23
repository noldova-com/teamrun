/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, type ProviderIdentity } from "@noldova/teamrun.protocol";

export class SignInCheck {
  public readonly authStatus: AuthStatus;
  public readonly identity: ProviderIdentity | null;
  public readonly harnessVersion: string | null;
  public readonly error: string | null;
  public readonly runsWithoutSignIn: boolean;

  public constructor(authStatus: AuthStatus, identity: ProviderIdentity | null, harnessVersion: string | null, error: string | null,
    runsWithoutSignIn: boolean = false) {
    this.authStatus = authStatus;
    this.identity = identity;
    this.harnessVersion = harnessVersion;
    this.error = error;
    this.runsWithoutSignIn = runsWithoutSignIn;
  }

  public get ownStatus(): AuthStatus {
    return this.runsWithoutSignIn ? AuthStatus.LoggedOut : this.authStatus;
  }
}
