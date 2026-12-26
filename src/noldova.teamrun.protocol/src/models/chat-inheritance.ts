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
import { ForkedSession } from "./forked-session.js";
import { RequestedSettings } from "./requested-settings.js";

export class ChatInheritance {
  public readonly requested: RequestedSettings | null;
  public readonly providerId: string | null;
  public readonly sessionReset: boolean;
  public readonly forkedSession: ForkedSession | null;
  public readonly planApproved: boolean;
  public readonly heirId: string | null;

  public constructor(requested: RequestedSettings | null, providerId: string | null, sessionReset: boolean = false, forkedSession: ForkedSession | null = null,
    planApproved: boolean = false, heirId: string | null = null) {
    if (!Object.isNull(providerId))
      ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);

    this.requested = requested;
    this.providerId = providerId;
    this.sessionReset = sessionReset;
    this.forkedSession = forkedSession;
    this.planApproved = planApproved;
    this.heirId = heirId;
  }

  public static fromJson(value: unknown, path?: string): ChatInheritance {
    return ChatInheritance.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ChatInheritance {
    const requested = reader.readNullableObject(Resources.requestedField);
    const forkedSession = reader.readNullableObject(Resources.forkedSessionField);
    return new ChatInheritance(Object.isNull(requested) ? null : RequestedSettings.fromReader(requested), reader.readNullableString(Resources.providerIdField),
      reader.readBoolean(Resources.sessionResetField), Object.isNull(forkedSession) ? null : ForkedSession.fromReader(forkedSession),
      reader.readBoolean(Resources.planApprovedField), reader.hasField(Resources.heirIdField) ? reader.readNullableString(Resources.heirIdField) : null);
  }

  public withHeir(heirId: string | null, requested: RequestedSettings | null = this.requested, providerId: string | null = this.providerId): ChatInheritance {
    return new ChatInheritance(requested, providerId, this.sessionReset, this.forkedSession, this.planApproved, heirId);
  }

  public toJson(): JsonObject {
    return {
      [Resources.requestedField]: this.requested?.toJson() ?? null,
      [Resources.providerIdField]: this.providerId,
      [Resources.sessionResetField]: this.sessionReset,
      [Resources.forkedSessionField]: this.forkedSession?.toJson() ?? null,
      [Resources.planApprovedField]: this.planApproved,
      ...Object.isNull(this.heirId) ? {} : { [Resources.heirIdField]: this.heirId }
    };
  }
}
