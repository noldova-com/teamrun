/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, MessageDetail, Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { OfferedChoice } from "./offered-choice.js";

export class MemberSettingsLine {
  private readonly teammate: Teammate;
  private readonly byTeammateId: string | null;
  private readonly byName: string | null;
  private readonly choice: OfferedChoice | null;
  private readonly provider: string | null;
  private readonly isMoved: boolean;

  public constructor(teammate: Teammate, byTeammateId: string | null, byName: string | null, choice: OfferedChoice | null, provider: string | null,
    isMoved: boolean) {
    this.teammate = teammate;
    this.byTeammateId = byTeammateId;
    this.byName = byName;
    this.choice = choice;
    this.provider = provider;
    this.isMoved = isMoved;
  }

  public toDetail(createdAt: string): MessageDetail {
    const choice = this.choice;
    const moved = this.isMoved ? this.provider : null;
    const defaultOf = !this.isMoved && choice?.isDefault === true ? this.provider : null;
    const payload: JsonObject = {
      [ProtocolResources.sourceField]: ProtocolResources.memberSettingsSource,
      [ProtocolResources.teammateIdField]: this.teammate.id,
      [ProtocolResources.teammateNameField]: this.teammate.name,
      [ProtocolResources.byTeammateIdField]: this.byTeammateId,
      [ProtocolResources.byNameField]: this.byName,
      [ProtocolResources.settingsField]: choice?.settings.toJson() ?? null,
      ...Object.isNull(choice) ? {} : { [ProtocolResources.namesField]: choice.toNames() },
      ...this.isMoved ? { [ProtocolResources.providerField]: moved } : {},
      ...Object.isNull(defaultOf) ? {} : { [ProtocolResources.defaultOfField]: defaultOf }
    };
    const text = Resources.formatMemberSettings(this.teammate.name, this.byName, choice?.model ?? null, choice?.effort ?? null, choice?.speed ?? null,
      Object.isNull(choice), moved, defaultOf);
    return new MessageDetail(0, DetailKind.Note, text, payload, createdAt);
  }
}
