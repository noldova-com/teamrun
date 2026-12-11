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

import { ApiKeyVendor } from "../enums/api-key-vendor.js";
import { Resources } from "../resources.js";

export class ApiKey {
  public readonly id: string;
  public readonly vendor: ApiKeyVendor | null;
  public readonly label: string;
  public readonly createdAt: string;
  public readonly updatedAt: string;

  public constructor(id: string, vendor: ApiKeyVendor | null, label: string, createdAt: string, updatedAt: string) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    if (!Object.isNull(vendor) && !Object.values(ApiKeyVendor).includes(vendor))
      throw new ArgumentException(Resources.invalidApiKeyVendor, Resources.vendorField);
    ArgumentException.throwIfNullOrWhitespace(label, Resources.labelField);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);
    ArgumentException.throwIfNullOrWhitespace(updatedAt, Resources.updatedAtField);

    this.id = id;
    this.vendor = vendor;
    this.label = label;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  public static fromJson(value: unknown, path?: string): ApiKey {
    const reader = JsonReader.fromValue(value, path);
    return new ApiKey(reader.readNonBlankString(Resources.idField), ApiKey.vendorOf(reader.readNullableString(Resources.vendorField)),
      reader.readNonBlankString(Resources.labelField), reader.readNonBlankString(Resources.createdAtField),
      reader.readNonBlankString(Resources.updatedAtField));
  }

  public static vendorOf(name: string | null): ApiKeyVendor | null {
    const vendor = Object.values(ApiKeyVendor).find(t => t === name);
    return Object.isUndefined(vendor) ? null : vendor;
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.vendorField]: this.vendor,
      [Resources.labelField]: this.label,
      [Resources.createdAtField]: this.createdAt,
      [Resources.updatedAtField]: this.updatedAt
    };
  }
}
