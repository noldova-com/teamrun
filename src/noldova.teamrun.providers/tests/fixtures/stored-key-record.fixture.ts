/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { JsonObject } from "@noldova/context.json";

export class StoredKeyRecord {
  public readonly build: (keys: string) => JsonObject;
  public readonly providerKind: string | null;

  public constructor(build: (keys: string) => JsonObject, providerKind: string | null = null) {
    this.build = build;
    this.providerKind = providerKind;
  }
}
