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
      const fullId = ClaudeModelRows.fullIdOf(model, models);
      if (ClaudeModelRows.isDefault(model))
        rows.push(...ClaudeModelRows.defaultRowsOf(model, fullId, models));
      else if (Object.isNull(fullId))
        rows.push(new ClaudeModelRow(model.value, ClaudeModelRows.unversionedNameOf(model), model));
      else if (!listed.has(fullId)) {
        listed.add(fullId);
        const same = ClaudeModelRows.namedBy(fullId, models);
        const info = ClaudeModelRows.infoOf(fullId, same, models) ?? model;
        rows.push(new ClaudeModelRow(ClaudeModelRows.rowIdOf(fullId, models), ClaudeModelRows.versionedNameOf(info), ClaudeModelRows.resolved(info, fullId), fullId,
          [...new Set(same.map(t => t.value))].filter(t => !ClaudeModelRows.isExact(t) && ClaudeModelRows.movesTo(t, fullId, models))));
      }
    }
    return rows.map(t => ClaudeModelRows.withContextName(t, rows));
  }

  public static isMoving(id: string): boolean {
    return id !== Resources.claudeDefaultModel && !ClaudeModelRows.isExact(id);
  }

  private static defaultRowsOf(model: ModelInfo, fullId: string | null, models: readonly ModelInfo[]): readonly ClaudeModelRow[] {
    if (Object.isNull(fullId))
      return [new ClaudeModelRow(model.value, model.displayName, model)];
    const same = ClaudeModelRows.namedBy(fullId, models);
    const shared = ClaudeModelRows.infoOf(fullId, same, models) ?? same[0];
    if (!Object.isUndefined(shared))
      return [new ClaudeModelRow(model.value, ClaudeModelRows.versionedNameOf(shared), model, fullId)];
    const version = ClaudeModelRows.versionOf(fullId);
    if (Object.isNull(version))
      return [new ClaudeModelRow(model.value, model.displayName, model)];
    const id = ClaudeModelRows.rowIdOf(fullId, models);
    const name = fullId.endsWith(Resources.claudeLongContextSuffix) ? `${version.displayName}${Resources.claudeLongContextNote}` : version.displayName;
    return [
      new ClaudeModelRow(model.value, name, model, fullId),
      new ClaudeModelRow(id, name, { ...ClaudeModelRows.resolved(model, fullId), value: id, displayName: name, description: String.empty }, fullId)
    ];
  }

  private static namedBy(fullId: string, models: readonly ModelInfo[]): readonly ModelInfo[] {
    return models.filter(t => !ClaudeModelRows.isDefault(t) && ClaudeModelRows.fullIdOf(t, models) === fullId);
  }

  private static movesTo(name: string, fullId: string, models: readonly ModelInfo[]): boolean {
    const resolved = new Set(models.filter(t => t.value === name).map(t => ClaudeModelRows.fullIdOf(t, models)).filter(t => !Object.isNull(t)));
    const matching = [...resolved].filter(t => resolved.size === 1 || ClaudeModelRows.suffixOf(t) === ClaudeModelRows.suffixOf(name));
    return matching.length === 1 && matching[0] === fullId;
  }

  private static withContextName(row: ClaudeModelRow, rows: readonly ClaudeModelRow[]): ClaudeModelRow {
    const name = ClaudeModelRows.withoutContextName(row.name);
    const isLong = ClaudeModelRows.isLongContext(row);
    if (!rows.some(t => ClaudeModelRows.isLongContext(t) !== isLong && ClaudeModelRows.withoutContextName(t.name) === name))
      return row;
    const own = name === row.name ? `${name}${Resources.claudeLongContextNote}` : row.name;
    return new ClaudeModelRow(row.id, isLong ? own : name, row.info, row.resolvedModel, row.movingIds);
  }

  private static withoutContextName(name: string): string {
    return name.replace(Resources.claudeLongContextName, String.empty);
  }

  private static isLongContext(row: ClaudeModelRow): boolean {
    return [row.id, row.resolvedModel ?? String.empty].some(t => t.endsWith(Resources.claudeLongContextSuffix));
  }

  private static infoOf(fullId: string, same: readonly ModelInfo[], models: readonly ModelInfo[]): ModelInfo | undefined {
    const id = ClaudeModelRows.rowIdOf(fullId, models);
    return same.find(t => t.value === id) ?? same.find(t => ClaudeModelRows.isExact(t.value));
  }

  private static resolved(info: ModelInfo, fullId: string): ModelInfo {
    return { ...info, resolvedModel: `${ClaudeModelRows.withoutSuffix(fullId)}${ClaudeModelRows.suffixOf(info.resolvedModel ?? String.empty)}` };
  }

  private static fullIdOf(model: ModelInfo, models: readonly ModelInfo[]): string | null {
    const resolved = model.resolvedModel ?? String.empty;
    const isNamed = ClaudeModelRows.isDefault(model) || Resources.claudeModelVersion.test(ClaudeModelRows.versionedNameOf(model));
    if (ClaudeModelRows.isExact(model.value))
      return `${ClaudeModelRows.datedIdOf(ClaudeModelRows.withoutSuffix(model.value), models)}${ClaudeModelRows.suffixOf(model.value)}`;
    if (!ClaudeModelRows.isExact(resolved) || !isNamed)
      return null;
    return `${ClaudeModelRows.datedIdOf(ClaudeModelRows.withoutSuffix(resolved), models)}${ClaudeModelRows.suffixOf(resolved) || ClaudeModelRows.suffixOf(model.value)}`;
  }

  private static rowIdOf(fullId: string, models: readonly ModelInfo[]): string {
    const dated = ClaudeModelRows.withoutSuffix(fullId);
    const undated = ClaudeModelRows.withoutDate(dated);
    return ClaudeModelRows.exactIdsIn(models).includes(undated) && ClaudeModelRows.datedIdOf(undated, models) === dated
      ? `${undated}${ClaudeModelRows.suffixOf(fullId)}` : fullId;
  }

  private static datedIdOf(id: string, models: readonly ModelInfo[]): string {
    const isDated = (other: string): boolean => other !== id && ClaudeModelRows.withoutDate(other) === id;
    const own = models.filter(t => ClaudeModelRows.withoutSuffix(t.value) === id).map(t => ClaudeModelRows.withoutSuffix(t.resolvedModel ?? String.empty)).filter(isDated);
    const [dated, ...others] = [...new Set(own.length > 0 ? own.toSorted() : ClaudeModelRows.exactIdsIn(models).filter(isDated))];
    return Object.isUndefined(dated) || own.length === 0 && others.length > 0 ? id : dated;
  }

  private static exactIdsIn(models: readonly ModelInfo[]): readonly string[] {
    return models.flatMap(t => [t.value, t.resolvedModel ?? String.empty]).map(t => ClaudeModelRows.withoutSuffix(t)).filter(t => ClaudeModelRows.isExact(t));
  }

  private static isDefault(model: ModelInfo): boolean {
    return model.value === Resources.claudeDefaultModel;
  }

  private static isExact(id: string): boolean {
    return Resources.claudeExactModel.test(ClaudeModelRows.withoutSuffix(id));
  }

  private static suffixOf(id: string): string {
    return Resources.claudeModelSuffix.exec(id)?.[0] ?? String.empty;
  }

  private static withoutDate(id: string): string {
    return id.replace(Resources.claudeModelDate, String.empty);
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

  private static versionOf(id: string): ClaudeModelVersion | null {
    const [, family, major, minor] = Resources.claudeModelId.exec(id) ?? [];
    if (Object.isUndefined(family) || Object.isUndefined(major))
      return null;
    return new ClaudeModelVersion(family, Object.isUndefined(minor) ? major : `${major}.${minor}`);
  }
}
