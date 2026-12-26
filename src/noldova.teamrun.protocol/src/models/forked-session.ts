/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ForkedSession {
  public readonly kind: string;
  public readonly providerId: string | null;
  public readonly nativeSessionId: string;
  public readonly resumeAt: string | null;
  public readonly origin: string | null;

  public constructor(kind: string, providerId: string | null, nativeSessionId: string, resumeAt: string | null = null, origin: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(kind, Resources.kindField);
    ArgumentException.throwIfNullOrWhitespace(nativeSessionId, Resources.nativeSessionIdField);
    if (!Object.isNull(resumeAt))
      ArgumentException.throwIfNullOrWhitespace(resumeAt, Resources.resumeAtField);
    if (!Object.isNull(origin))
      ArgumentException.throwIfNullOrWhitespace(origin, Resources.originField);

    this.kind = kind;
    this.providerId = providerId;
    this.nativeSessionId = nativeSessionId;
    this.resumeAt = resumeAt;
    this.origin = origin;
  }

  public static fromJson(value: unknown, path?: string): ForkedSession {
    return ForkedSession.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ForkedSession {
    return new ForkedSession(
      reader.readNonBlankString(Resources.kindField),
      reader.readNullableString(Resources.providerIdField),
      reader.readNonBlankString(Resources.nativeSessionIdField),
      reader.hasField(Resources.resumeAtField) ? reader.readNullableString(Resources.resumeAtField) : null,
      reader.hasField(Resources.originField) ? reader.readNullableString(Resources.originField) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind,
      [Resources.providerIdField]: this.providerId,
      [Resources.nativeSessionIdField]: this.nativeSessionId,
      [Resources.resumeAtField]: this.resumeAt,
      ...Object.isNull(this.origin) ? {} : { [Resources.originField]: this.origin }
    };
  }

  public withOrigin(origin: string | null): ForkedSession {
    return new ForkedSession(this.kind, this.providerId, this.nativeSessionId, this.resumeAt, origin);
  }

  public matches(kind: string, providerId: string | null): boolean {
    return this.kind === kind && this.providerId === providerId;
  }
}
