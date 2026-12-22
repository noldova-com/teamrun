/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ModelInfo } from "@anthropic-ai/claude-agent-sdk";

export class ClaudeModelRow {
  public readonly id: string;
  public readonly name: string;
  public readonly info: ModelInfo;
  public readonly resolvedModel: string | null;
  public readonly movingIds: readonly string[];

  public constructor(id: string, name: string, info: ModelInfo, resolvedModel: string | null = info.resolvedModel ?? null, movingIds: readonly string[] = []) {
    this.id = id;
    this.name = name;
    this.info = info;
    this.resolvedModel = resolvedModel;
    this.movingIds = [...movingIds];
  }
}
