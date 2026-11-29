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

import { Resources } from "../../resources.js";

export class OrganizationReportParams {
  public readonly teammateId: string;
  public readonly reportId: string;
  public readonly organizationId: string | null;

  public constructor(teammateId: string, reportId: string, organizationId: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    ArgumentException.throwIfNullOrWhitespace(reportId, Resources.reportIdField);
    if (!Object.isNull(organizationId))
      ArgumentException.throwIfNullOrWhitespace(organizationId, Resources.organizationIdField);

    this.teammateId = teammateId;
    this.reportId = reportId;
    this.organizationId = organizationId;
  }

  public static fromJson(value: unknown, path?: string): OrganizationReportParams {
    const reader = JsonReader.fromValue(value, path);
    return new OrganizationReportParams(
      reader.readNonBlankString(Resources.teammateIdField),
      reader.readNonBlankString(Resources.reportIdField),
      reader.hasField(Resources.organizationIdField) && !Object.isNull(reader.readNullableString(Resources.organizationIdField))
        ? reader.readNonBlankString(Resources.organizationIdField) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.teammateIdField]: this.teammateId,
      [Resources.reportIdField]: this.reportId,
      [Resources.organizationIdField]: this.organizationId
    };
  }
}
