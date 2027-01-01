/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ProviderUpdateRecord {
  public readonly kind: string;
  public readonly version: string | null;
  public readonly seenAt: number;
  public readonly offeredVersion: string | null;
  public readonly failedVersion: string | null;
  public readonly cancelledVersion: string | null;
  public readonly updatedVersion: string | null;
  public readonly updatedAt: number | null;

  public constructor(kind: string, version: string | null = null, seenAt: number = 0, offeredVersion: string | null = null, failedVersion: string | null = null,
    cancelledVersion: string | null = null, updatedVersion: string | null = null, updatedAt: number | null = null) {
    this.kind = kind;
    this.version = version;
    this.seenAt = seenAt;
    this.offeredVersion = offeredVersion;
    this.failedVersion = failedVersion;
    this.cancelledVersion = cancelledVersion;
    this.updatedVersion = updatedVersion;
    this.updatedAt = updatedAt;
  }

  public static fromReader(reader: JsonReader): ProviderUpdateRecord {
    return new ProviderUpdateRecord(reader.readNonBlankString(Resources.kindField), reader.readNullableString(Resources.newestVersionField),
      reader.readInteger(Resources.seenAtField), reader.readNullableString(Resources.offeredVersionField), reader.readNullableString(Resources.failedVersionField),
      reader.readNullableString(Resources.cancelledVersionField), reader.readNullableString(Resources.updatedVersionField),
      reader.readNullableInteger(Resources.providerUpdatedAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind,
      [Resources.newestVersionField]: this.version,
      [Resources.seenAtField]: this.seenAt,
      [Resources.offeredVersionField]: this.offeredVersion,
      [Resources.failedVersionField]: this.failedVersion,
      [Resources.cancelledVersionField]: this.cancelledVersion,
      [Resources.updatedVersionField]: this.updatedVersion,
      [Resources.providerUpdatedAtField]: this.updatedAt
    };
  }

  public seen(version: string | null, now: number): ProviderUpdateRecord {
    if (version === this.version && (Object.isNull(version) || this.seenAt <= now))
      return this;
    return new ProviderUpdateRecord(this.kind, version, Object.isNull(version) ? 0 : now, null, null, null, this.updatedVersion, this.updatedAt);
  }

  public dueAt(): number | null {
    return Object.isNull(this.version) ? null : this.seenAt + Resources.providerUpdateWait;
  }

  public isDue(now: number): boolean {
    const due = this.dueAt();
    return !Object.isNull(due) && now >= due;
  }

  public installsAt(): number | null {
    return this.version === this.cancelledVersion ? null : this.dueAt();
  }

  public offered(): ProviderUpdateRecord {
    return new ProviderUpdateRecord(this.kind, this.version, this.seenAt, this.version, this.failedVersion, this.cancelledVersion, this.updatedVersion, this.updatedAt);
  }

  public failed(): ProviderUpdateRecord {
    return new ProviderUpdateRecord(this.kind, this.version, this.seenAt, this.offeredVersion, this.version, this.cancelledVersion, this.updatedVersion, this.updatedAt);
  }

  public cancelled(): ProviderUpdateRecord {
    return new ProviderUpdateRecord(this.kind, this.version, this.seenAt, this.offeredVersion, this.failedVersion, this.version, this.updatedVersion, this.updatedAt);
  }

  public updated(version: string, now: number): ProviderUpdateRecord {
    return new ProviderUpdateRecord(this.kind, null, 0, null, null, null, version, now);
  }
}
