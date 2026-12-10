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

import { ApiKeyVendor } from "../../enums/api-key-vendor.js";
import { Resources } from "../../resources.js";

export class ApiKeyCreateParams {
  public readonly vendor: ApiKeyVendor;
  public readonly label: string;
  public readonly reference: string;

  public constructor(vendor: ApiKeyVendor, label: string, reference: string) {
    if (!Object.values(ApiKeyVendor).includes(vendor))
      throw new ArgumentException(Resources.invalidApiKeyVendor, Resources.vendorField);
    ArgumentException.throwIfNullOrWhitespace(label, Resources.labelField);
    if (!Resources.apiKeyReferencePattern.test(reference))
      throw new ArgumentException(Resources.invalidApiKeyReference, Resources.referenceField);

    this.vendor = vendor;
    this.label = label;
    this.reference = reference;
  }

  public static fromJson(value: unknown, path?: string): ApiKeyCreateParams {
    const reader = JsonReader.fromValue(value, path);
    return new ApiKeyCreateParams(reader.readOneOf(Resources.vendorField, Object.values(ApiKeyVendor)), reader.readNonBlankString(Resources.labelField),
      reader.readNonBlankString(Resources.referenceField));
  }

  public toJson(): JsonObject {
    return { [Resources.vendorField]: this.vendor, [Resources.labelField]: this.label, [Resources.referenceField]: this.reference };
  }
}
