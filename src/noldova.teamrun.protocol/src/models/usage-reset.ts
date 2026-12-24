/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class UsageReset {
  public readonly id: string;
  public readonly expiresAt: string | null;
  public readonly title: string | null;
  public readonly description: string | null;

  public constructor(id: string, expiresAt: string | null, title: string | null = null, description: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    if (!Object.isNull(expiresAt))
      ArgumentException.throwIfNullOrWhitespace(expiresAt, Resources.expiresAtField);
    if (!Object.isNull(title))
      ArgumentException.throwIfNullOrWhitespace(title, Resources.titleField);
    if (!Object.isNull(description))
      ArgumentException.throwIfNullOrWhitespace(description, Resources.descriptionField);

    this.id = id;
    this.expiresAt = expiresAt;
    this.title = title;
    this.description = description;
  }

  public get expiry(): number {
    return Object.isNull(this.expiresAt) ? Number.POSITIVE_INFINITY : Date.parse(this.expiresAt);
  }

  public get kind(): string {
    return this.title ?? Resources.fullResetTitle;
  }

  public static fromReader(reader: JsonReader): UsageReset {
    return new UsageReset(reader.readNonBlankString(Resources.idField), reader.readNullableString(Resources.expiresAtField),
      reader.readNullableString(Resources.titleField), reader.readNullableString(Resources.descriptionField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.expiresAtField]: this.expiresAt,
      [Resources.titleField]: this.title,
      [Resources.descriptionField]: this.description
    };
  }
}
