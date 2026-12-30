/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type { TurnTools } from "@noldova/teamrun.core";
import type { MessageAttachment } from "@noldova/teamrun.protocol";

import type { RecordingTurnListener } from "../fixtures/recording-turn-listener.fixture.js";

export interface ILocalTurnOptions {
  readonly mode?: string | null;
  readonly prompt?: string;
  readonly resume?: string | null;
  readonly tools?: TurnTools;
  readonly attachments?: readonly MessageAttachment[];
  readonly instructions?: string;
  readonly instructionsWithoutTools?: string;
  readonly freshPrompt?: string;
  readonly effort?: string | null;
  readonly model?: string;
  readonly managed?: boolean;
  readonly providerless?: boolean;
  readonly address?: string;
  readonly contextWindow?: number;
  readonly isolated?: boolean;
  readonly listener?: RecordingTurnListener;
  readonly signal?: AbortSignal;
  readonly environment?: Readonly<Record<string, string>>;
  readonly extraDirectories?: readonly string[];
  readonly scratchDirectory?: string;
  readonly requiresCompleteAnswer?: boolean;
  readonly answerSchema?: JsonObject;
  readonly summaryHeading?: string;
  readonly confirmSending?: () => Promise<void>;
}
