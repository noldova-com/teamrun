/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";

import { LocalResources } from "../services/local/local-resources.js";
import { LocalSavedValues } from "../services/local/local-saved-values.js";
import { LocalContentPart } from "./local-content-part.js";

export class LocalHostResult {
  public readonly isError: boolean;
  private readonly saved: LocalSavedValues;
  private readonly raw: unknown;
  private readonly content: readonly (JsonReader | null)[] | null;

  private constructor(raw: unknown, content: readonly (JsonReader | null)[] | null, isError: boolean, saved: LocalSavedValues) {
    this.saved = saved;
    this.raw = raw;
    this.content = content;
    this.isError = isError;
  }

  public get images(): readonly LocalContentPart[] {
    return Object.isNull(this.content) ? [] : this.content.flatMap(t => this.imagesOf(t));
  }

  public static fromJson(value: unknown, saved: LocalSavedValues): LocalHostResult {
    const reader = JsonReader.fromValue(value);
    const content = reader.hasField(LocalResources.contentField) ? reader.readValue(LocalResources.contentField) : null;
    const isStructured = Array.isArray(content) && content.length === 0 && reader.hasField(LocalResources.structuredContentField);
    const parts = Array.isArray(content) && !isStructured ? content.map(t => LocalHostResult.isObject(t) ? JsonReader.fromValue(t) : null) : null;
    return new LocalHostResult(isStructured ? reader.readValue(LocalResources.structuredContentField) : value, parts, reader.hasField(LocalResources.isErrorField) && reader.readValue(LocalResources.isErrorField) === true, saved);
  }

  public textFor(sees: boolean): string {
    return this.saved.hide(Object.isNull(this.content) ? JSON.stringify(this.raw) : this.content.map(t => this.textOf(t, sees)).join("\n"));
  }

  private imagesOf(part: JsonReader | null): LocalContentPart[] {
    if (Object.isNull(part) || LocalHostResult.stringOf(part, LocalResources.typeField) !== LocalResources.imageType)
      return [];
    const data = LocalHostResult.stringOf(part, LocalResources.dataField);
    const mediaType = LocalHostResult.stringOf(part, LocalResources.mimeTypeField);
    return Object.isNull(data) || Object.isNull(mediaType) || this.isHidden(data, mediaType) ? [] : [LocalContentPart.ofImage(mediaType, data)];
  }

  private textOf(part: JsonReader | null, sees: boolean): string {
    if (Object.isNull(part))
      return LocalResources.formatPartDropped(LocalResources.unknownPart);
    const text = LocalHostResult.stringOf(part, LocalResources.textField);
    if (!Object.isNull(text))
      return text;
    const type = LocalHostResult.stringOf(part, LocalResources.typeField);
    if (type === LocalResources.imageType)
      return !sees ? LocalResources.imageDropped : this.isHidden(LocalHostResult.stringOf(part, LocalResources.dataField),
        LocalHostResult.stringOf(part, LocalResources.mimeTypeField)) ? LocalResources.imageHidden : LocalResources.imageAttached;
    const resource = part.hasField(LocalResources.resourceField) ? part.readValue(LocalResources.resourceField) : null;
    const resourceText = LocalHostResult.isObject(resource) ? LocalHostResult.stringOf(JsonReader.fromValue(resource), LocalResources.textField) : null;
    if (!Object.isNull(resourceText))
      return resourceText;
    return LocalResources.formatPartDropped(Object.isNull(type) ? LocalResources.unknownPart : type, LocalHostResult.stringOf(part, LocalResources.uriField));
  }

  private isHidden(data: string | null, mediaType: string | null): boolean {
    return !Object.isNull(data) && this.saved.isInBytes(data) || !Object.isNull(mediaType) && this.saved.hide(mediaType) !== mediaType;
  }

  private static stringOf(reader: JsonReader, field: string): string | null {
    if (!reader.hasField(field))
      return null;
    const value = reader.readValue(field);
    return Object.isString(value) ? value : null;
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return !Object.isNull(value) && typeof value === "object" && !Array.isArray(value);
  }
}
