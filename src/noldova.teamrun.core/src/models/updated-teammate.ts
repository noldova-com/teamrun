/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";

export class UpdatedTeammate {
  public readonly teammate: Teammate;
  public readonly loweredModes: readonly string[];

  public constructor(teammate: Teammate, loweredModes: readonly string[]) {
    this.teammate = teammate;
    this.loweredModes = loweredModes;
  }

  public toJson(): JsonObject {
    return { ...this.teammate.toJson(), ...this.loweredModes.length === 0 ? {} : { [ProtocolResources.loweredModesField]: this.loweredModes } };
  }
}
