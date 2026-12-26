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

export class KeptSession {
  public readonly providerId: string;
  public readonly nativeSessionId: string;

  public constructor(providerId: string, nativeSessionId: string) {
    ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);
    ArgumentException.throwIfNullOrWhitespace(nativeSessionId, Resources.nativeSessionIdField);

    this.providerId = providerId;
    this.nativeSessionId = nativeSessionId;
  }

  public static fromJson(value: unknown, path?: string): KeptSession {
    return KeptSession.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): KeptSession {
    return new KeptSession(reader.readNonBlankString(Resources.providerIdField), reader.readNonBlankString(Resources.nativeSessionIdField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.providerIdField]: this.providerId,
      [Resources.nativeSessionIdField]: this.nativeSessionId
    };
  }
}
