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
import { Organization } from "../organization.js";

export class OrganizationMoveParams {
  public readonly organizationId: string;
  public readonly order: number;

  public constructor(organizationId: string, order: number) {
    ArgumentException.throwIfNullOrWhitespace(organizationId, Resources.organizationIdField);
    Organization.validateOrder(order);

    this.organizationId = organizationId;
    this.order = order;
  }

  public static fromJson(value: unknown, path?: string): OrganizationMoveParams {
    const reader = JsonReader.fromValue(value, path);
    return new OrganizationMoveParams(reader.readNonBlankString(Resources.organizationIdField), reader.readInteger(Resources.orderField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.organizationIdField]: this.organizationId,
      [Resources.orderField]: this.order
    };
  }
}
