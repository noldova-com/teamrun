/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { LocalResources } from "../services/local/local-resources.js";

export class LocalEndpoint {
  public readonly address: string;
  public readonly key: string | null;

  public constructor(address: string, key: string | null) {
    this.address = address;
    this.key = key;
  }

  public get headers(): Readonly<Record<string, string>> {
    return Object.isNull(this.key) ? LocalResources.jsonHeaders
      : { ...LocalResources.jsonHeaders, [LocalResources.authorizationHeader]: LocalResources.formatBearer(this.key) };
  }
}
