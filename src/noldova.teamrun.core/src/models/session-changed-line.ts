/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, type Provider, Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { LoweredMode } from "./lowered-mode.js";

export class SessionChangedLine {
  private readonly teammate: Teammate;
  private readonly text: string;

  private constructor(teammate: Teammate, text: string) {
    this.teammate = teammate;
    this.text = text;
  }

  public static ofOwnProvider(teammate: Teammate, provider: Provider, isKept: boolean): SessionChangedLine {
    return new SessionChangedLine(teammate, Resources.formatSessionProviderChanged(teammate.name, provider.label, isKept));
  }

  public static ofMovedProvider(teammate: Teammate, before: Provider, after: Provider): SessionChangedLine {
    return new SessionChangedLine(teammate, Resources.formatSessionProviderMoved(teammate.name, after.label, before.profileDir !== after.profileDir));
  }

  public static ofRemovedProvider(teammate: Teammate, removed: Provider, next: Provider): SessionChangedLine {
    return new SessionChangedLine(teammate, Resources.formatSessionProviderRemoved(teammate.name, removed.label, next.label));
  }

  public static ofTakeOver(teammate: Teammate, goesOn: boolean): SessionChangedLine {
    return new SessionChangedLine(teammate, Resources.formatSessionTakenOver(teammate.name, goesOn));
  }

  public static ofLoweredMode(teammate: Teammate, lowered: LoweredMode): SessionChangedLine {
    return new SessionChangedLine(teammate, lowered.lineOf(teammate.name));
  }

  public toDetail(createdAt: string): MessageDetail {
    return new MessageDetail(0, DetailKind.Note, this.text, {
      [ProtocolResources.sourceField]: ProtocolResources.sessionChangedSource,
      [ProtocolResources.teammateIdField]: this.teammate.id,
      [ProtocolResources.teammateNameField]: this.teammate.name
    }, createdAt);
  }
}
