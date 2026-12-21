/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ModelInfo } from "@anthropic-ai/claude-agent-sdk";

import { ClaudeModelRow } from "../../models/claude-model-row.js";
import { ClaudeModelVersion } from "../../models/claude-model-version.js";
import { Resources } from "../../resources.js";

export class ClaudeModelRows {
  public static of(models: readonly ModelInfo[]): readonly ClaudeModelRow[] {
    const rows: ClaudeModelRow[] = [];
    const exact = new Set(models.filter(t => Object.isNull(ClaudeModelRows.exactIdOf(t))).map(t => ClaudeModelRows.keyOf(t)));
    const moving = new Map<string, string[]>();
    for (const model of models.filter(t => !Object.isNull(ClaudeModelRows.exactIdOf(t)))) {
      const key = ClaudeModelRows.keyOf(model);
      moving.set(key, [...moving.get(key) ?? [], model.value]);
    }
    const listed = new Set<string>();
    for (const model of models) {
      const id = ClaudeModelRows.exactIdOf(model);
      const key = ClaudeModelRows.keyOf(model);
      if (Object.isNull(id))
        rows.push(new ClaudeModelRow(model.value, model, ClaudeModelRows.isExact(model) ? moving.get(key) : []));
      else if (!exact.has(key) && !listed.has(key)) {
        listed.add(key);
        rows.push(new ClaudeModelRow(id, model, moving.get(key)));
      }
      const own = ClaudeModelRows.ownRowOf(model, models);
      if (!Object.isNull(own))
        rows.push(own);
    }
    return rows;
  }

  public static nameOf(model: ModelInfo, models: readonly ModelInfo[]): string {
    if (model.value !== Resources.claudeDefaultModel)
      return ClaudeModelRows.versionedName(model);
    const same = ClaudeModelRows.sameAs(model, models);
    return Object.isUndefined(same) ? ClaudeModelRows.versionOf(model.resolvedModel)?.displayName ?? model.displayName : ClaudeModelRows.versionedName(same);
  }

  private static ownRowOf(model: ModelInfo, models: readonly ModelInfo[]): ClaudeModelRow | null {
    const version = model.value === Resources.claudeDefaultModel ? ClaudeModelRows.versionOf(model.resolvedModel) : null;
    if (Object.isNull(version) || Object.isUndefined(model.resolvedModel) || !Object.isUndefined(ClaudeModelRows.sameAs(model, models)))
      return null;
    return new ClaudeModelRow(model.resolvedModel, { ...model, value: model.resolvedModel, displayName: version.displayName, description: String.empty });
  }

  private static sameAs(model: ModelInfo, models: readonly ModelInfo[]): ModelInfo | undefined {
    return models.find(t => t.value !== model.value && !Object.isUndefined(t.resolvedModel) && t.resolvedModel === model.resolvedModel);
  }

  private static exactIdOf(model: ModelInfo): string | null {
    const resolved = model.resolvedModel;
    if (Object.isUndefined(resolved) || resolved === model.value || model.value === Resources.claudeDefaultModel || ClaudeModelRows.isExact(model)
      || !Resources.claudeModelVersion.test(ClaudeModelRows.versionedName(model)))
      return null;
    return ClaudeModelRows.keyOf(model);
  }

  private static isExact(model: ModelInfo): boolean {
    return model.value === model.resolvedModel || Resources.claudeModelId.test(model.value);
  }

  private static keyOf(model: ModelInfo): string {
    if (Object.isUndefined(model.resolvedModel) || model.value === Resources.claudeDefaultModel || !Resources.claudeModelVersion.test(ClaudeModelRows.versionedName(model)))
      return model.value;
    const suffix = Resources.claudeModelSuffix.exec(model.value)?.[0] ?? String.empty;
    return model.resolvedModel.endsWith(suffix) ? model.resolvedModel : `${model.resolvedModel}${suffix}`;
  }

  private static versionedName(model: ModelInfo): string {
    if (Resources.claudeModelVersion.test(model.displayName) || Object.isUndefined(model.resolvedModel) && !ClaudeModelRows.isExact(model))
      return model.displayName;
    const noteAt = model.displayName.indexOf(Resources.claudeModelNoteStart);
    const family = noteAt < 0 ? model.displayName : model.displayName.slice(0, noteAt);
    const described = model.description.startsWith(`${family} `)
      ? Resources.claudeModelVersionStart.exec(model.description.slice(family.length + 1)) : null;
    const own = ClaudeModelRows.versionOf(model.resolvedModel);
    const version = described?.[1] ?? (own?.family === family.toLowerCase() ? own.version : null);
    return Object.isNull(version) ? model.displayName : `${family} ${version}${model.displayName.slice(family.length)}`;
  }

  private static versionOf(id: string | undefined): ClaudeModelVersion | null {
    const match = Object.isUndefined(id) ? null : Resources.claudeModelId.exec(id);
    const [, family, major, minor] = match ?? [];
    if (Object.isUndefined(family) || Object.isUndefined(major))
      return null;
    return new ClaudeModelVersion(family, Object.isUndefined(minor) ? major : `${major}.${minor}`);
  }
}
