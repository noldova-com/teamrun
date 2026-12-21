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
    const listed = new Set<string>();
    for (const model of models) {
      const exactId = ClaudeModelRows.exactIdOf(model, models);
      if (ClaudeModelRows.isDefault(model))
        rows.push(...ClaudeModelRows.defaultRowsOf(model, exactId, models));
      else if (Object.isNull(exactId))
        rows.push(new ClaudeModelRow(model.value, ClaudeModelRows.unversionedNameOf(model), model));
      else if (!listed.has(exactId)) {
        listed.add(exactId);
        const same = ClaudeModelRows.namedBy(exactId, models);
        const info = same.find(t => ClaudeModelRows.isExact(t.value)) ?? model;
        const id = ClaudeModelRows.isExact(info.value) ? info.value : exactId;
        rows.push(new ClaudeModelRow(id, ClaudeModelRows.versionedNameOf(info), { ...info, resolvedModel: info.resolvedModel ?? exactId }, same.map(t => t.value).filter(t => t !== id)));
      }
    }
    return rows;
  }

  public static isMoving(id: string): boolean {
    return id !== Resources.claudeDefaultModel && !ClaudeModelRows.isExact(id);
  }

  private static defaultRowsOf(model: ModelInfo, exactId: string | null, models: readonly ModelInfo[]): readonly ClaudeModelRow[] {
    const same = Object.isNull(exactId) ? [] : ClaudeModelRows.namedBy(exactId, models);
    const shared = same.find(t => ClaudeModelRows.isExact(t.value)) ?? same[0];
    if (!Object.isUndefined(shared))
      return [new ClaudeModelRow(model.value, ClaudeModelRows.versionedNameOf(shared), model)];
    const version = ClaudeModelRows.versionOf(exactId);
    if (Object.isNull(exactId) || Object.isNull(version))
      return [new ClaudeModelRow(model.value, model.displayName, model)];
    const name = exactId.endsWith(Resources.claudeLongContextSuffix) ? `${version.displayName}${Resources.claudeLongContextNote}` : version.displayName;
    return [
      new ClaudeModelRow(model.value, name, model),
      new ClaudeModelRow(exactId, name, { ...model, value: exactId, displayName: name, description: String.empty })
    ];
  }

  private static namedBy(exactId: string, models: readonly ModelInfo[]): readonly ModelInfo[] {
    return models.filter(t => !ClaudeModelRows.isDefault(t) && ClaudeModelRows.exactIdOf(t, models) === exactId);
  }

  private static exactIdOf(model: ModelInfo, models: readonly ModelInfo[]): string | null {
    const suffix = Resources.claudeModelSuffix.exec(model.value)?.[0] ?? String.empty;
    const resolved = model.resolvedModel ?? String.empty;
    if (!ClaudeModelRows.isExact(resolved))
      return ClaudeModelRows.isExact(model.value) ? `${ClaudeModelRows.fullIdOf(ClaudeModelRows.withoutSuffix(model.value), models)}${suffix}` : null;
    if (!ClaudeModelRows.isDefault(model) && !ClaudeModelRows.isExact(model.value) && !Resources.claudeModelVersion.test(ClaudeModelRows.versionedNameOf(model)))
      return null;
    return `${ClaudeModelRows.fullIdOf(ClaudeModelRows.withoutSuffix(resolved), models)}${Resources.claudeModelSuffix.exec(resolved)?.[0] ?? suffix}`;
  }

  private static fullIdOf(id: string, models: readonly ModelInfo[]): string {
    const resolvedOf = (model: ModelInfo): string => ClaudeModelRows.withoutSuffix(model.resolvedModel ?? String.empty);
    const others = models.filter(t => ClaudeModelRows.isExact(resolvedOf(t)) && resolvedOf(t) !== id);
    const same = others.find(t => ClaudeModelRows.withoutSuffix(t.value) === id) ?? others.find(t => resolvedOf(t).replace(Resources.claudeModelDate, String.empty) === id);
    return Object.isUndefined(same) ? id : resolvedOf(same);
  }

  private static isDefault(model: ModelInfo): boolean {
    return model.value === Resources.claudeDefaultModel;
  }

  private static isExact(id: string): boolean {
    return Resources.claudeExactModel.test(ClaudeModelRows.withoutSuffix(id));
  }

  private static withoutSuffix(id: string): string {
    return id.replace(Resources.claudeModelSuffix, String.empty);
  }

  private static unversionedNameOf(model: ModelInfo): string {
    const name = model.displayName.split(Resources.claudeModelVersion).map(t => t.trim()).filter(t => t.length > 0).join(" ");
    return name.length === 0 ? model.value : name;
  }

  private static versionedNameOf(model: ModelInfo): string {
    if (Resources.claudeModelVersion.test(model.displayName))
      return model.displayName;
    const noteAt = model.displayName.indexOf(Resources.claudeModelNoteStart);
    const family = noteAt < 0 ? model.displayName : model.displayName.slice(0, noteAt);
    const described = model.description.startsWith(`${family} `)
      ? Resources.claudeModelVersionStart.exec(model.description.slice(family.length + 1)) : null;
    const own = ClaudeModelRows.versionOf(model.resolvedModel ?? model.value);
    const version = described?.[1] ?? (own?.family === family.toLowerCase() ? own.version : null);
    return Object.isNull(version) ? model.displayName : `${family} ${version}${model.displayName.slice(family.length)}`;
  }

  private static versionOf(id: string | null): ClaudeModelVersion | null {
    const match = Object.isNull(id) ? null : Resources.claudeModelId.exec(id);
    const [, family, major, minor] = match ?? [];
    if (Object.isUndefined(family) || Object.isUndefined(major))
      return null;
    return new ClaudeModelVersion(family, Object.isUndefined(minor) ? major : `${major}.${minor}`);
  }
}
