/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { UsageReset } from "./usage-reset.js";

export class UsageResets {
  public readonly available: number;
  public readonly known: readonly UsageReset[];

  public constructor(available: number, known: readonly UsageReset[] = []) {
    if (!Number.isSafeInteger(available) || available < 1 || known.length > available)
      throw new ArgumentException(Resources.usageResetsInvalid, Resources.availableField);

    this.available = available;
    this.known = known.toSorted((a, b) => a.expiry === b.expiry ? 0 : a.expiry - b.expiry);
  }

  public get next(): UsageReset | null {
    return this.known[0] ?? null;
  }

  public get differ(): boolean {
    return new Set(this.known.map(t => t.kind)).size > 1;
  }

  public static fromJson(value: unknown, path?: string): UsageResets {
    const reader = JsonReader.fromValue(value, path);
    return new UsageResets(reader.readNumber(Resources.availableField), reader.readObjectArray(Resources.knownField).map(t => UsageReset.fromReader(t)));
  }

  public leftAt(now: number): UsageResets | null {
    const left = this.known.filter(t => t.expiry > now);
    const available = this.available - (this.known.length - left.length);
    return available === 0 ? null : new UsageResets(available, left);
  }

  public toJson(): JsonObject {
    return {
      [Resources.availableField]: this.available,
      [Resources.knownField]: this.known.map(t => t.toJson())
    };
  }
}
