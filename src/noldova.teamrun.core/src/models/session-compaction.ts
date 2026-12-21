/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import type { Provider } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class SessionCompaction {
  public readonly provider: Provider | null;
  public readonly nativeSessionId: string;
  public readonly workingDirectory: string;
  public readonly summary: string;
  public readonly keptTokens: number;
  public readonly instructionEdits: ReadonlyMap<string, string>;

  public constructor(provider: Provider | null, nativeSessionId: string, workingDirectory: string, summary: string, keptTokens: number,
    instructionEdits: ReadonlyMap<string, string> = Resources.noInstructionEdits) {
    ArgumentException.throwIfNullOrWhitespace(nativeSessionId, Resources.nativeSessionIdParameterName);
    ArgumentException.throwIfNullOrWhitespace(workingDirectory, Resources.workingDirectoryParameterName);
    ArgumentException.throwIfNullOrWhitespace(summary, Resources.summaryParameterName);
    ArgumentOutOfRangeException.throwIfNegative(keptTokens, Resources.keptTokensParameterName);
    ArgumentOutOfRangeException.throwIfNotInteger(keptTokens, Resources.keptTokensParameterName);

    this.provider = provider;
    this.nativeSessionId = nativeSessionId;
    this.workingDirectory = workingDirectory;
    this.summary = summary;
    this.keptTokens = keptTokens;
    this.instructionEdits = instructionEdits;
  }

  public static limitOf(windowTokens: number): number {
    return windowTokens - Math.max(Math.floor(windowTokens * Resources.ownCompactionHeadroomShare),
      Math.min(Resources.ownCompactionReserve, Math.floor(windowTokens / Resources.ownCompactionKeptDivisor)));
  }

  public static keptOf(windowTokens: number): number {
    return Math.min(Resources.ownCompactionKeptTokens, Math.floor(windowTokens / Resources.ownCompactionKeptDivisor));
  }
}
