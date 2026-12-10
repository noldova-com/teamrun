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

import { OrganizationNodeKind } from "../enums/organization-node-kind.js";
import { Resources } from "../resources.js";
import { OrganizationParent } from "./organization-parent.js";

export class ChatPlace {
  public readonly organizationId: string;
  public readonly parent: OrganizationParent;

  public constructor(organizationId: string, parent: OrganizationParent) {
    ArgumentException.throwIfNullOrWhitespace(organizationId, Resources.organizationIdField);
    if (parent.kind === OrganizationNodeKind.Person)
      throw new ArgumentException(Resources.chatPlaceUnderPerson, Resources.parentField);

    this.organizationId = organizationId;
    this.parent = parent;
  }

  public static fromJson(value: unknown, path?: string): ChatPlace {
    return ChatPlace.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ChatPlace {
    const parent = reader.readObject(Resources.parentField);
    return new ChatPlace(reader.readNonBlankString(Resources.organizationIdField), OrganizationParent.fromReader(parent));
  }

  public equals(other: ChatPlace): boolean {
    return this.organizationId === other.organizationId && this.parent.equals(other.parent);
  }

  public toJson(): JsonObject {
    return {
      [Resources.organizationIdField]: this.organizationId,
      [Resources.parentField]: this.parent.toJson()
    };
  }
}
