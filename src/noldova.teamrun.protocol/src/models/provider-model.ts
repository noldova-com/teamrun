/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { ProviderContextWindows } from "./provider-context-windows.js";
import { ProviderSpeed } from "./provider-speed.js";

export class ProviderModel {
  public readonly id: string;
  public readonly displayName: string;
  public readonly description: string;
  public readonly effortLevels: readonly string[] | null;
  public readonly isDefault: boolean;
  public readonly resolvedModel: string | null;
  public readonly supportsImages: boolean | null;
  public readonly defaultEffort: string | null;
  public readonly effortNames: Readonly<Record<string, string>>;
  public readonly speeds: readonly ProviderSpeed[];
  public readonly defaultSpeed: string | null;
  public readonly contextWindows: ProviderContextWindows | null;
  public readonly unavailableReason: string | null;
  public readonly configuredEffort: string | null;
  public readonly effortNotes: Readonly<Record<string, string>>;
  public readonly movingIds: readonly string[];

  public constructor(id: string, displayName: string, description: string, effortLevels: readonly string[] | null,
    isDefault: boolean, resolvedModel: string | null, supportsImages: boolean | null, defaultEffort: string | null = null,
    effortNames: Readonly<Record<string, string>> = {}, speeds: readonly ProviderSpeed[] = [], defaultSpeed: string | null = null,
    contextWindows: ProviderContextWindows | null = null, unavailableReason: string | null = null, configuredEffort: string | null = null,
    effortNotes: Readonly<Record<string, string>> = {}, movingIds: readonly string[] = []) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(displayName, Resources.displayNameField);
    for (const effort of effortLevels ?? [])
      ArgumentException.throwIfNullOrWhitespace(effort, Resources.effortLevelsField);
    if (!Object.isNull(defaultEffort) && !(effortLevels ?? []).includes(defaultEffort))
      throw new ArgumentException(Resources.effortNotListed, Resources.defaultEffortField);
    for (const [level, name] of Object.entries(effortNames)) {
      ArgumentException.throwIfNullOrWhitespace(name, Resources.effortNamesField);
      if (!(effortLevels ?? []).includes(level) && level !== configuredEffort)
        throw new ArgumentException(Resources.effortNotListed, Resources.effortNamesField);
    }
    for (const [level, note] of Object.entries(effortNotes)) {
      ArgumentException.throwIfNullOrWhitespace(note, Resources.effortNotesField);
      if (!(effortLevels ?? []).includes(level))
        throw new ArgumentException(Resources.effortNotListed, Resources.effortNotesField);
    }
    if (new Set(speeds.map(t => t.id)).size !== speeds.length)
      throw new ArgumentException(Resources.speedRepeated, Resources.speedsField);
    if (!Object.isNull(defaultSpeed) && !speeds.some(t => t.id === defaultSpeed))
      throw new ArgumentException(Resources.speedNotListed, Resources.defaultSpeedField);
    if (!Object.isNull(unavailableReason))
      ArgumentException.throwIfNullOrWhitespace(unavailableReason, Resources.unavailableReasonField);
    if (!Object.isNull(configuredEffort))
      ArgumentException.throwIfNullOrWhitespace(configuredEffort, Resources.configuredEffortField);

    for (const movingId of movingIds)
      ArgumentException.throwIfNullOrWhitespace(movingId, Resources.movingIdsField);

    this.id = id;
    this.displayName = displayName;
    this.description = description;
    this.effortLevels = Object.isNull(effortLevels) ? null : [...effortLevels];
    this.isDefault = isDefault;
    this.resolvedModel = resolvedModel;
    this.supportsImages = supportsImages;
    this.defaultEffort = defaultEffort;
    this.effortNames = { ...effortNames };
    this.speeds = [...speeds];
    this.defaultSpeed = defaultSpeed;
    this.contextWindows = contextWindows;
    this.unavailableReason = unavailableReason;
    this.configuredEffort = configuredEffort;
    this.effortNotes = { ...effortNotes };
    this.movingIds = [...movingIds];
  }

  public static fromJson(value: unknown, path?: string): ProviderModel {
    return ProviderModel.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ProviderModel {
    return new ProviderModel(reader.readNonBlankString(Resources.idField), reader.readNonBlankString(Resources.displayNameField),
      reader.readString(Resources.descriptionField),
      Object.isNull(reader.toJson()[Resources.effortLevelsField]) ? null : reader.readStringArray(Resources.effortLevelsField),
      reader.readBoolean(Resources.isDefaultField), reader.readNullableString(Resources.resolvedModelField),
      Object.isNull(reader.toJson()[Resources.supportsImagesField]) ? null : reader.readBoolean(Resources.supportsImagesField),
      reader.hasField(Resources.defaultEffortField) ? reader.readNullableString(Resources.defaultEffortField) : null,
      ProviderModel.namesFromJson(reader),
      reader.hasField(Resources.speedsField) ? reader.readObjectArray(Resources.speedsField).map(t => ProviderSpeed.fromReader(t)) : [],
      reader.hasField(Resources.defaultSpeedField) ? reader.readNullableString(Resources.defaultSpeedField) : null,
      ProviderModel.windowsFromJson(reader),
      reader.hasField(Resources.unavailableReasonField) ? reader.readNullableString(Resources.unavailableReasonField) : null,
      reader.hasField(Resources.configuredEffortField) ? reader.readNullableString(Resources.configuredEffortField) : null,
      ProviderModel.notesFromJson(reader), reader.hasField(Resources.movingIdsField) ? reader.readStringArray(Resources.movingIdsField) : []);
  }

  private static notesFromJson(reader: JsonReader): Record<string, string> {
    if (!reader.hasField(Resources.effortNotesField))
      return {};
    const notes = reader.readObject(Resources.effortNotesField);
    return Object.fromEntries(Object.keys(notes.toJson()).map(t => [t, notes.readNonBlankString(t)]));
  }

  private static windowsFromJson(reader: JsonReader): ProviderContextWindows | null {
    const windows = reader.hasField(Resources.contextWindowsField) ? reader.readNullableObject(Resources.contextWindowsField) : null;
    return Object.isNull(windows) ? null : ProviderContextWindows.fromReader(windows);
  }

  private static namesFromJson(reader: JsonReader): Record<string, string> {
    const names = reader.hasField(Resources.effortNamesField) ? reader.readObject(Resources.effortNamesField) : null;
    return Object.fromEntries(Object.keys(names?.toJson() ?? {}).map(t => [t, names!.readNonBlankString(t)]));
  }

  public get isFile(): boolean {
    return ProviderModel.isFilePath(this.id);
  }

  public static isFilePath(id: string): boolean {
    return Resources.modelFilePathPattern.test(id);
  }

  public static nameOf(id: string): string {
    const path = id.replace(Resources.modelFileTrailingSeparatorsPattern, String.empty);
    const file = ProviderModel.isFilePath(id) ? Resources.modelFileNamePattern.exec(path)?.[0] ?? null : null;
    if (Object.isNull(file))
      return id;
    const extension = Resources.modelFileExtensions.find(t => file.length > t.length && file.toLowerCase().endsWith(t));
    return Object.isUndefined(extension) ? file : file.slice(0, -extension.length);
  }

  public static findIn(models: readonly ProviderModel[], id: string | null): ProviderModel | undefined {
    const matching = models.filter(t => t.matches(id));
    return matching.find(t => t.id === id) ?? (Object.isNull(id) ? undefined : matching.find(t => !t.isDefault)) ?? matching[0];
  }

  public static exactIdIn(models: readonly ProviderModel[], id: string | null): string | null {
    return models.find(t => !Object.isNull(id) && t.movingIds.includes(id))?.id ?? id;
  }

  public matches(id: string | null): boolean {
    return Object.isNull(id) ? this.isDefault : id === this.id || id === this.resolvedModel || this.movingIds.includes(id);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.displayNameField]: this.displayName,
      [Resources.descriptionField]: this.description,
      [Resources.effortLevelsField]: Object.isNull(this.effortLevels) ? null : [...this.effortLevels],
      [Resources.isDefaultField]: this.isDefault,
      [Resources.resolvedModelField]: this.resolvedModel,
      [Resources.supportsImagesField]: this.supportsImages,
      [Resources.defaultEffortField]: this.defaultEffort,
      [Resources.effortNamesField]: { ...this.effortNames },
      [Resources.speedsField]: this.speeds.map(t => t.toJson()),
      [Resources.defaultSpeedField]: this.defaultSpeed,
      ...Object.isNull(this.contextWindows) ? {} : { [Resources.contextWindowsField]: this.contextWindows.toJson() },
      ...Object.isNull(this.unavailableReason) ? {} : { [Resources.unavailableReasonField]: this.unavailableReason },
      ...Object.isNull(this.configuredEffort) ? {} : { [Resources.configuredEffortField]: this.configuredEffort },
      ...Object.keys(this.effortNotes).length === 0 ? {} : { [Resources.effortNotesField]: { ...this.effortNotes } },
      ...this.movingIds.length === 0 ? {} : { [Resources.movingIdsField]: [...this.movingIds] }
    };
  }
}
