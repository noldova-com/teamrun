/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ApiKeyGrant } from "./api-key-grant.js";

export class PiKeyEntry {
  public readonly grant: ApiKeyGrant;
  public readonly credential: string;
  public readonly value: string;

  public constructor(grant: ApiKeyGrant, credential: string, value: string) {
    this.grant = grant;
    this.credential = credential;
    this.value = value;
  }
}
