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
import { ObservedSettings } from "./observed-settings.js";
import { RequestedSettings } from "./requested-settings.js";
import { RoleApplication } from "../enums/role-application.js";
import { ReplyUsage } from "./reply-usage.js";

export class Provenance {
  public readonly providerId: string | null;
  public readonly requested: RequestedSettings;
  public readonly observed: ObservedSettings;
  public readonly nativeSessionId: string | null;
  public readonly resumedNativeSession: boolean;
  public readonly nativeTurnId: string | null;
  public readonly roleApplied: RoleApplication | null;
  public readonly usage: ReplyUsage | null;
  public readonly commandAlone: boolean;
  public readonly awaitsAccount: boolean;

  public constructor(
    providerId: string | null,
    requested: RequestedSettings,
    observed: ObservedSettings,
    nativeSessionId: string | null,
    resumedNativeSession: boolean,
    nativeTurnId: string | null = null,
    roleApplied: RoleApplication | null = null,
    usage: ReplyUsage | null = null,
    commandAlone: boolean = false,
    awaitsAccount: boolean = false) {
    if (resumedNativeSession && Object.isNull(nativeSessionId))
      throw new ArgumentException(Resources.resumedWithoutSession, Resources.resumedNativeSessionField);

    this.providerId = providerId;
    this.requested = requested;
    this.observed = observed;
    this.nativeSessionId = nativeSessionId;
    this.resumedNativeSession = resumedNativeSession;
    this.nativeTurnId = nativeTurnId;
    this.roleApplied = roleApplied;
    this.usage = usage;
    this.commandAlone = commandAlone;
    this.awaitsAccount = awaitsAccount;
  }

  public static fromJson(value: unknown, path?: string): Provenance {
    return Provenance.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): Provenance {
    const requested = reader.readObject(Resources.requestedField);
    const observed = reader.readObject(Resources.observedField);
    const usage = reader.hasField(Resources.usageField) ? reader.readObject(Resources.usageField) : null;
    return new Provenance(
      reader.readNullableString(Resources.providerIdField),
      RequestedSettings.fromReader(requested),
      ObservedSettings.fromReader(observed),
      reader.readNullableString(Resources.nativeSessionIdField),
      reader.readBoolean(Resources.resumedNativeSessionField),
      reader.hasField(Resources.nativeTurnIdField) ? reader.readNullableString(Resources.nativeTurnIdField) : null,
      reader.hasField(Resources.roleAppliedField) && !Object.isNull(reader.readNullableString(Resources.roleAppliedField))
        ? reader.readOneOf(Resources.roleAppliedField, Object.values(RoleApplication)) : null,
      Object.isNull(usage) ? null : ReplyUsage.fromReader(usage),
      reader.hasField(Resources.commandAloneField) && reader.readBoolean(Resources.commandAloneField),
      reader.hasField(Resources.awaitsAccountField) && reader.readBoolean(Resources.awaitsAccountField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.providerIdField]: this.providerId,
      [Resources.requestedField]: this.requested.toJson(),
      [Resources.observedField]: this.observed.toJson(),
      [Resources.nativeSessionIdField]: this.nativeSessionId,
      [Resources.resumedNativeSessionField]: this.resumedNativeSession,
      [Resources.nativeTurnIdField]: this.nativeTurnId,
      ...(Object.isNull(this.roleApplied) ? {} : { [Resources.roleAppliedField]: this.roleApplied }),
      ...(Object.isNull(this.usage) ? {} : { [Resources.usageField]: this.usage.toJson() }),
      ...(this.commandAlone ? { [Resources.commandAloneField]: true } : {}),
      ...(this.awaitsAccount ? { [Resources.awaitsAccountField]: true } : {})
    };
  }

  public withNativeSession(nativeSessionId: string | null, resumedNativeSession: boolean, nativeTurnId: string | null = this.nativeTurnId): Provenance {
    return new Provenance(this.providerId, this.requested, this.observed, nativeSessionId, resumedNativeSession, nativeTurnId, this.roleApplied, this.usage,
      this.commandAlone, this.awaitsAccount);
  }

  public withMode(mode: string | null): Provenance {
    const { kind, model, effort, speed, planFirst, contextWindow } = this.requested;
    return new Provenance(this.providerId, new RequestedSettings(kind, model, effort, speed, mode, planFirst, contextWindow), this.observed,
      this.nativeSessionId, this.resumedNativeSession, this.nativeTurnId, this.roleApplied, this.usage, this.commandAlone, this.awaitsAccount);
  }

  public withObserved(observed: ObservedSettings): Provenance {
    return new Provenance(this.providerId, this.requested, observed, this.nativeSessionId, this.resumedNativeSession,
      this.nativeTurnId, this.roleApplied, this.usage, this.commandAlone, this.awaitsAccount);
  }

  public withRoleApplied(roleApplied: RoleApplication | null): Provenance {
    return new Provenance(this.providerId, this.requested, this.observed,
      this.nativeSessionId, this.resumedNativeSession, this.nativeTurnId, roleApplied, this.usage, this.commandAlone, this.awaitsAccount);
  }

  public withUsage(usage: ReplyUsage): Provenance {
    return new Provenance(this.providerId, this.requested, this.observed, this.nativeSessionId, this.resumedNativeSession, this.nativeTurnId,
      this.roleApplied, Object.isNull(this.usage) ? usage : this.usage.merge(usage), this.commandAlone, this.awaitsAccount);
  }

  public withCommandAlone(): Provenance {
    return new Provenance(this.providerId, this.requested, this.observed, this.nativeSessionId, this.resumedNativeSession, this.nativeTurnId,
      this.roleApplied, this.usage, true, this.awaitsAccount);
  }

  public withAccountAwaited(awaitsAccount: boolean): Provenance {
    return new Provenance(this.providerId, this.requested, this.observed, this.nativeSessionId, this.resumedNativeSession, this.nativeTurnId,
      this.roleApplied, this.usage, this.commandAlone, awaitsAccount);
  }
}
