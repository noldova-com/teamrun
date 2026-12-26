/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ApprovalRefusal } from "@noldova/teamrun.protocol";

import { ModeGatePath } from "../../enums/mode-gate-path.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { ModeGateCeiling } from "../../models/mode-gate-ceiling.js";
import type { ModeGateItem } from "../../models/mode-gate-item.js";
import { ModeGateVerdict } from "../../models/mode-gate-verdict.js";
import { ModeLevels } from "../../models/mode-levels.js";
import { Resources } from "../../resources.js";

export class ModeGate {
  private static readonly grants: readonly ModeGatePath[] = [ModeGatePath.ApprovalDecision, ModeGatePath.Grant, ModeGatePath.Send];
  private readonly adapterOf: (kind: string) => IProviderAdapter;
  private readonly ceilingOfAsync: (item: ModeGateItem) => Promise<ModeGateCeiling | null>;
  private readonly teammates: Map<string, number> = new Map();
  private readonly chats: Map<string, number> = new Map();
  private readonly planned: Map<string, number> = new Map();
  private planRequests: number = 0;

  public constructor(adapterOf: (kind: string) => IProviderAdapter, ceilingOfAsync: (item: ModeGateItem) => Promise<ModeGateCeiling | null>) {
    this.adapterOf = adapterOf;
    this.ceilingOfAsync = ceilingOfAsync;
  }

  public changed(teammateId: string | null, chatId: string | null): void {
    if (!Object.isNull(teammateId))
      this.teammates.set(teammateId, (this.teammates.get(teammateId) ?? 0) + 1);
    if (!Object.isNull(chatId))
      this.chats.set(chatId, (this.chats.get(chatId) ?? 0) + 1);
  }

  public planFirst(chatId: string): void {
    this.planRequests += 1;
    this.planned.set(chatId, this.planRequests);
  }

  public get planVersion(): number {
    return this.planRequests;
  }

  public plansAgainSince(chatId: string, version: number): boolean {
    return (this.planned.get(chatId) ?? 0) > version;
  }

  public generationOf(item: ModeGateItem): string {
    return `${String(this.teammates.get(item.reply.teammateId ?? String.empty) ?? 0)}:${String(this.chats.get(item.reply.chatId) ?? 0)}`;
  }

  public decisionPathOf(kind: string, nativeKind: string): ModeGatePath {
    return this.adapterOf(kind).planExitKind === nativeKind ? ModeGatePath.PlanExit : ModeGatePath.ApprovalDecision;
  }

  public async passAsync(item: ModeGateItem): Promise<string | null> {
    return (await this.verdictAsync(item)).refusal;
  }

  public async verdictAsync(item: ModeGateItem): Promise<ModeGateVerdict> {
    for (;;) {
      const generation = this.generationOf(item);
      const verdict = await this.checkAsync(item);
      if (this.generationOf(item) === generation)
        return new ModeGateVerdict(verdict.refusal, verdict.stops, generation, verdict.refusalReason);
    }
  }

  private async checkAsync(item: ModeGateItem): Promise<ModeGateVerdict> {
    const ceiling = await this.ceilingOfAsync(item);
    if (Object.isNull(ceiling))
      return new ModeGateVerdict(null, false);
    const adapter = this.adapterOf(item.kind);
    const kind = adapter.descriptor.displayName;
    const refusal = ModeGate.refusalOf(item, ceiling, adapter);
    if (!Object.isNull(refusal))
      return new ModeGateVerdict(refusal, true);
    if (!ModeGate.grants.includes(item.path))
      return new ModeGateVerdict(null, false);
    if (item.planning)
      return new ModeGateVerdict(Resources.formatGrantWhilePlanning(ceiling.teammate, kind), false, String.empty, ApprovalRefusal.Restricted);
    return new ModeGateVerdict(this.readsOnly(ceiling) ? Resources.formatGrantReadOnly(ceiling.teammate, kind) : null, false, String.empty, ApprovalRefusal.Restricted);
  }

  private readsOnly(ceiling: ModeGateCeiling): boolean {
    if (ceiling.level > Resources.handOffReadOnlyLevel)
      return false;
    return Object.isNull(ceiling.ownKind) || this.adapterOf(ceiling.ownKind).modes.length > 0;
  }

  private static refusalOf(item: ModeGateItem, ceiling: ModeGateCeiling, adapter: IProviderAdapter): string | null {
    const kind = adapter.descriptor.displayName;
    if (ceiling.plansFirst && !item.planning && !item.leftPlan)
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
