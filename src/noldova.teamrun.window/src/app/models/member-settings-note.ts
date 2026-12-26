/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, type Message, MessageAuthor, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class MemberSettingsNote {
  public constructor(public readonly teammateName: string, public readonly byName: string | null, public readonly model: string | null,
    public readonly effort: string | null, public readonly speed: string | null, public readonly createdAt: string,
    public readonly provider: string | null = null, public readonly defaultOf: string | null = null) {
  }

  public get cleared(): boolean {
    return Object.isNull(this.provider) && Object.isNull(this.defaultOf) && Object.isNull(this.model)
      && Object.isNull(this.effort) && Object.isNull(this.speed);
  }

  public static of(message: Message): MemberSettingsNote | null {
    if (message.author !== MessageAuthor.TeamRun)
      return null;
    for (const detail of message.details) {
      const payload = MemberSettingsNote.objectOf(detail.payload);
      if (detail.kind === DetailKind.Note && !Object.isNull(payload) && payload[ProtocolResources.sourceField] === ProtocolResources.memberSettingsSource) {
        const settings = MemberSettingsNote.objectOf(payload[ProtocolResources.settingsField] ?? null);
        const names = MemberSettingsNote.objectOf(payload[ProtocolResources.namesField] ?? null);
        const [model, effort, speed] = [ProtocolResources.modelField, ProtocolResources.effortField, ProtocolResources.speedField]
          .map(t => MemberSettingsNote.textOf(names?.[t]) ?? MemberSettingsNote.textOf(settings?.[t]));
        return new MemberSettingsNote(MemberSettingsNote.textOf(payload[ProtocolResources.teammateNameField]) ?? "",
          MemberSettingsNote.textOf(payload[ProtocolResources.byNameField]), model ?? null, effort ?? null, speed ?? null, message.createdAt,
          MemberSettingsNote.textOf(payload[ProtocolResources.providerField]), MemberSettingsNote.textOf(payload[ProtocolResources.defaultOfField]));
      }
    }
    return null;
  }

  private static objectOf(value: JsonValue): JsonObject | null {
    return MemberSettingsNote.isJsonObject(value) ? value : null;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static textOf(value: JsonValue | undefined): string | null {
    return Object.isString(value) ? value : null;
  }
}
