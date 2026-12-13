/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader, type JsonObject } from "@noldova/context.json";

import { OrganizationNodeKind } from "../enums/organization-node-kind.js";
import { Resources } from "../resources.js";
import { NodeType } from "./node-type.js";
import { OrganizationParent } from "./organization-parent.js";

export class Department {
  public readonly id: string;
  public readonly name: string;
  public readonly typeId: string;
  public readonly parent: OrganizationParent;
  public readonly leaderId: string | null;
  public readonly order: number;
  public readonly createdAt: string;
  public readonly updatedAt: string;
  public readonly color: string | null;

  public constructor(
    id: string,
    name: string,
    typeId: string,
    parent: OrganizationParent,
    leaderId: string | null,
    order: number,
    createdAt: string,
    updatedAt: string,
    color: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    Department.validateName(name);
    ArgumentException.throwIfNullOrWhitespace(typeId, Resources.typeIdField);
    if (parent.kind === OrganizationNodeKind.Department && parent.id === id)
      throw new ArgumentException(Resources.departmentOwnParent, Resources.parentField);
    if (!Object.isNull(leaderId))
      ArgumentException.throwIfNullOrWhitespace(leaderId, Resources.leaderIdField);
    Department.validateOrder(order);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);
    ArgumentException.throwIfNullOrWhitespace(updatedAt, Resources.updatedAtField);
    NodeType.validateColor(color);

    this.id = id;
    this.name = name;
    this.typeId = typeId;
    this.parent = parent;
    this.leaderId = leaderId;
    this.order = order;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
    this.color = color;
  }

  public get parentId(): string | null {
    return this.parent.kind === OrganizationNodeKind.Department ? this.parent.id : null;
  }

  public colorOf(type: NodeType | null): string | null {
    return this.color ?? (Object.isNull(type) ? null : type.color);
  }

  public static validateName(name: string): void {
    if (!Department.allowsName(name))
      throw new ArgumentException(Resources.invalidDepartmentName, Resources.nameField);
  }

  public static readName(reader: JsonReader): string {
    const name = reader.readString(Resources.nameField);
    if (!Department.allowsName(name))
      throw new JsonException(Resources.invalidDepartmentName, `${reader.path}.${Resources.nameField}`);
    return name;
  }

  public static validateOrder(order: number): void {
    if (!Number.isSafeInteger(order) || order < 0)
      throw new ArgumentException(Resources.invalidDepartmentOrder, Resources.orderField);
  }

  public static fromJson(value: unknown, path?: string): Department {
    return Department.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): Department {
    return new Department(
      reader.readNonBlankString(Resources.idField),
      Department.readName(reader),
      reader.readNonBlankString(Resources.typeIdField),
      Department.readParent(reader),
      reader.readNullableString(Resources.leaderIdField),
      reader.readInteger(Resources.orderField),
      reader.readNonBlankString(Resources.createdAtField),
      reader.readNonBlankString(Resources.updatedAtField),
      reader.hasField(Resources.colorField) ? NodeType.readColor(reader) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.nameField]: this.name,
      [Resources.typeIdField]: this.typeId,
      [Resources.parentField]: this.parent.toJson(),
      [Resources.leaderIdField]: this.leaderId,
      [Resources.orderField]: this.order,
      [Resources.createdAtField]: this.createdAt,
      [Resources.updatedAtField]: this.updatedAt,
      ...Object.isNull(this.color) ? {} : { [Resources.colorField]: this.color }
    };
  }

  private static readParent(reader: JsonReader): OrganizationParent {
    const parent = reader.readObject(Resources.parentField);
    return OrganizationParent.fromReader(parent);
  }

  private static allowsName(name: string): boolean {
    return Resources.departmentNamePattern.test(name) && name.trim().length > 0;
  }
}
