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

export class ProviderMode {
  public readonly id: string;
  public readonly name: string;
  public readonly description: string | null;
  public readonly unrestricted: boolean;
  public readonly readOnly: boolean;
  public readonly editsUnasked: boolean;
  public readonly asksBeforeEdits: boolean;

  public constructor(id: string, name: string, description: string | null = null, unrestricted: boolean = false, readOnly: boolean = false,
    editsUnasked: boolean = false, asksBeforeEdits: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(name, Resources.nameField);
    if (!Object.isNull(description))
      ArgumentException.throwIfNullOrWhitespace(description, Resources.descriptionField);

    this.id = id;
    this.name = name;
    this.description = description;
    this.unrestricted = unrestricted;
    this.readOnly = readOnly;
    this.editsUnasked = editsUnasked;
    this.asksBeforeEdits = asksBeforeEdits;
  }

  public static fromJson(value: unknown, path?: string): ProviderMode {
    return ProviderMode.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ProviderMode {
    return new ProviderMode(reader.readNonBlankString(Resources.idField), reader.readNonBlankString(Resources.nameField),
      reader.readNullableString(Resources.descriptionField), reader.readBoolean(Resources.unrestrictedField), reader.readBoolean(Resources.readOnlyField),
      ProviderMode.readFlag(reader, Resources.editsUnaskedField), ProviderMode.readFlag(reader, Resources.asksBeforeEditsField));
  }

  private static readFlag(reader: JsonReader, field: string): boolean {
    return reader.hasField(field) && reader.readBoolean(field);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.nameField]: this.name,
      [Resources.descriptionField]: this.description,
      [Resources.unrestrictedField]: this.unrestricted,
      [Resources.readOnlyField]: this.readOnly,
      [Resources.editsUnaskedField]: this.editsUnasked,
      [Resources.asksBeforeEditsField]: this.asksBeforeEdits
    };
  }
}
