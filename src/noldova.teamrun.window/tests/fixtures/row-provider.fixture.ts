/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type AuthStatus, Provider, type ProviderIdentity } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class RowProvider {
  public static of(id: string, kind: string, label: string, authStatus: AuthStatus, identity: ProviderIdentity | null = null, lastError: string | null = null): Provider {
    return new Provider(id, kind, label, `D:\\profiles\\${id}`, authStatus, identity, "1.0", SampleData.timestamp, lastError, SampleData.timestamp);
  }

  public static served(id: string, kind: string, label: string, authStatus: AuthStatus, serverAddress: string, lastError: string | null = null): Provider {
    return new Provider(id, kind, label, `D:\\profiles\\${id}`, authStatus, null, null, SampleData.timestamp, lastError, SampleData.timestamp, true, false, null,
      null, serverAddress);
  }
}
