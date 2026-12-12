/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { ModeGateCeiling } from "../../models/mode-gate-ceiling.js";
import type { ModeGateItem } from "../../models/mode-gate-item.js";
import { ModeLevels } from "../../models/mode-levels.js";
import { Resources } from "../../resources.js";

export class ModeGate {
  private readonly adapterOf: (kind: string) => IProviderAdapter;
  private readonly ceilingOfAsync: (item: ModeGateItem) => Promise<ModeGateCeiling | null>;

  public constructor(adapterOf: (kind: string) => IProviderAdapter, ceilingOfAsync: (item: ModeGateItem) => Promise<ModeGateCeiling | null>) {
    this.adapterOf = adapterOf;
    this.ceilingOfAsync = ceilingOfAsync;
  }

  public async passAsync(item: ModeGateItem): Promise<string | null> {
    const ceiling = await this.ceilingOfAsync(item);
    if (Object.isNull(ceiling))
      return null;
    const adapter = this.adapterOf(item.kind);
    const kind = adapter.descriptor.displayName;
    if (ceiling.plansFirst && !item.planning)
      return Resources.formatPlanFirstTurnedOn(ceiling.teammate, kind);
    if (item.kind === ceiling.ownKind && item.mode === ceiling.ownMode)
      return null;
    const mode = item.mode ?? adapter.defaultMode;
    if ((!Object.isNull(mode) && mode === adapter.planMode) || ModeLevels.allows(adapter, mode, ceiling.level))
      return null;
    return Object.isNull(ModeLevels.translate(adapter, ceiling.level)) ? Resources.formatModeCeilingUnkept(ceiling.teammate, kind)
      : Resources.formatModeCeilingChanged(ceiling.teammate, kind);
  }
}
