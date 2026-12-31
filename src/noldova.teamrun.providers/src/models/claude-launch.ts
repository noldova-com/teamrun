/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EffortLevel } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import type { TurnRequest } from "@noldova/teamrun.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class ClaudeLaunch {
  private readonly parts: ReadonlyMap<string, string>;

  public constructor(parts: ReadonlyMap<string, string> = new Map()) {
    this.parts = parts;
  }

  public static of(executable: string, request: TurnRequest, effort: EffortLevel | null, profileDir: string | null, tools: readonly string[] | null,
    stepLimit: number | null, isTrusted: boolean): ClaudeLaunch {
    const provider = request.provider;
    const requested = request.requested;
    const parts: ReadonlyMap<string, unknown> = new Map<string, unknown>([
      [Resources.claudeProgramCause, executable],
      [Resources.claudeProviderCause, provider?.id ?? null],
      [Resources.claudeApiKeyCause, provider?.apiKeyId ?? null],
      [Resources.claudeProfileCause, profileDir],
      [Resources.claudeServerAddressCause, provider?.serverAddress ?? null],
      [Resources.claudeOwnServersCause, provider?.ownMcpServers === true],
      [Resources.claudeWorkingDirectoryCause, request.workingDirectory],
      [Resources.claudeInstructionsCause, request.instructions],
      [Resources.claudeModelCause, requested.model],
      [Resources.claudeEffortCause, effort],
      [Resources.claudeSpeedCause, requested.speed],
      [Resources.claudeModeCause, requested.mode],
      [Resources.claudePlanFirstCause, requested.planFirst],
      [Resources.claudeContextWindowCause, requested.contextWindow],
      [Resources.claudeEnvironmentCause, Object.entries(request.environment).filter(([name]) => name !== ProtocolResources.senderTokenVariable)],
      [Resources.claudeSharedServersCause, request.sharedServers.map(t => t.toJson())],
      [Resources.claudeSharedValuesCause, request.sharedServers.map(t => request.sharedValues.fingerprintOf(t.name))],
      [Resources.claudeToolsCause, tools],
      [Resources.claudeScratchCause, request.scratchDirectory],
      [Resources.claudeExtraFoldersCause, request.extraDirectories],
      [Resources.claudeMemoryCause, request.memory?.followsTeammate ?? null],
      [Resources.claudeStepLimitCause, stepLimit],
      [Resources.claudeTrustCause, isTrusted]
    ]);
    return new ClaudeLaunch(new Map([...parts].map(([cause, value]) => [cause, JSON.stringify(value)])));
  }

  public get isUnrestricted(): boolean {
    return this.parts.get(Resources.claudeModeCause) === JSON.stringify(Resources.bypassPermissionMode);
  }

  public withTrustOf(other: ClaudeLaunch): ClaudeLaunch {
    return new ClaudeLaunch(new Map([...this.parts, ...[...other.parts].filter(([cause]) => cause === Resources.claudeTrustCause)]));
  }

  public causesOf(next: ClaudeLaunch): readonly string[] {
    const changed = [...next.parts].filter(([cause, value]) => this.parts.get(cause) !== value).map(([cause]) => cause);
    const covered = new Set(changed.flatMap(t => Resources.claudeCoveredCauses.get(t) ?? []));
    return changed.filter(t => !covered.has(t));
  }
}
