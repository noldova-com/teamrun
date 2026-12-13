/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import type { ApiKeyVendor } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class RemovedApiKeyDigest {
  public readonly id: string;
  public readonly vendor: ApiKeyVendor;
  public readonly length: number;
  public readonly rolling: number;
  public readonly digest: string;
  public readonly removedAt: string;

  public constructor(id: string, vendor: ApiKeyVendor, length: number, rolling: number, digest: string, removedAt: string) {
    this.id = id;
    this.vendor = vendor;
    this.length = length;
    this.rolling = rolling;
    this.digest = digest;
    this.removedAt = removedAt;
  }

  public static of(vendor: ApiKeyVendor, value: string, removedAt: string): RemovedApiKeyDigest {
    let rolling = 0;
    for (let at = 0; at < value.length; at++)
      rolling = (rolling * Resources.keyDigestBase + value.charCodeAt(at)) % Resources.keyDigestModulus;
    return new RemovedApiKeyDigest(crypto.randomUUID(), vendor, value.length, rolling,
      createHash(Resources.keyDigestAlgorithm).update(value).digest(Resources.hexEncoding), removedAt);
  }

  public static fromJson(id: string, vendor: ApiKeyVendor, removedAt: string, value: unknown): RemovedApiKeyDigest {
    const reader = JsonReader.fromValue(value);
    return new RemovedApiKeyDigest(id, vendor, reader.readInteger(Resources.keyLengthField), reader.readInteger(Resources.keyRollingField),
      reader.readNonBlankString(Resources.keyDigestField), removedAt);
  }

  public toJson(): JsonObject {
    return {
      [Resources.keyLengthField]: this.length,
      [Resources.keyRollingField]: this.rolling,
      [Resources.keyDigestField]: this.digest
    };
  }
}
