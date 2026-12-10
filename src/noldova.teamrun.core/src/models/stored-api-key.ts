/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ApiKey } from "@noldova/teamrun.protocol";

export class StoredApiKey {
  public readonly key: ApiKey;
  public readonly reference: string;

  public constructor(key: ApiKey, reference: string) {
    this.key = key;
    this.reference = reference;
  }

  public get id(): string {
    return this.key.id;
  }

  public get createdAt(): string {
    return this.key.createdAt;
  }

  public get updatedAt(): string {
    return this.key.updatedAt;
  }
}
