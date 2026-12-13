/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Department, NodeType, OrganizationParent } from "@noldova/teamrun.protocol";

@TestClass
export class DepartmentTests {
  @TestMethod
  public preservesItsFieldsAndRejectsMalformedValues(): void {
    const value = new Department("d1", "Research & Development", "department", OrganizationParent.department("d0"), "t1", 2, "2026-11-20T00:00:00.000Z",
      "2026-11-20T01:00:00.000Z");
    const json = value.toJson();
    const top = Department.fromJson(new Department("d2", "Design", "department", OrganizationParent.person, null, 0, "c", "u").toJson());

    Assert.areEqual(JSON.stringify(json), JSON.stringify(Department.fromJson(json).toJson()));
    Assert.areEqual("d1,Research & Development,d0,t1,2", [value.id, value.name, value.parentId, value.leaderId, value.order].join(","));
    Assert.isNull(top.parentId);
    Assert.isNull(top.leaderId);
    Assert.isNull(new Department("d3", "Docs", "department", OrganizationParent.teammate("t1"), null, 0, "c", "u").parentId);
    Assert.areEqual("t1", Department.fromJson(new Department("d3", "Docs", "department", OrganizationParent.teammate("t1"), null, 0, "c", "u").toJson()).parent.id);
    Assert.areEqual("$.input.parent", Assert.throws(() => Department.fromJson({ ...json, parent: null }, "$.input"), JsonException).path);
    Assert.areEqual("$.input.parent.kind", Assert.throws(() => Department.fromJson({ ...json, parent: { kind: "Team", id: "d0" } }, "$.input"), JsonException).path);
    Assert.areEqual("$.input.name", Assert.throws(() => Department.fromJson({ ...json, name: "Two\nlines" }, "$.input"), JsonException).path);
    Assert.areEqual("$.input.order", Assert.throws(() => Department.fromJson({ ...json, order: "first" }, "$.input"), JsonException).path);
    Assert.areEqual("department", value.typeId);
    Assert.areEqual("$.input.typeId", Assert.throws(() => Department.fromJson({ ...json, typeId: " " }, "$.input"), JsonException).path);
  }

  @TestMethod
  public keepsItsOwnColorWritingItOnlyWhenSetAndOtherwiseTakesItsTypes(): void {
    const plain = new Department("d1", "Design", "team", OrganizationParent.person, null, 0, "c", "u");
    const own = new Department("d1", "Design", "team", OrganizationParent.person, null, 0, "c", "u", "#00aa88");
    const team = new NodeType("team", "Team", null, "teal", "c", "u");
    const bare = new NodeType("team", "Team", null, null, "c", "u");

    Assert.isFalse("color" in plain.toJson());
    Assert.isNull(Department.fromJson(plain.toJson()).color);
    Assert.areEqual("#00aa88", Department.fromJson(own.toJson()).color);
    Assert.areEqual("teal|#00aa88|null|null|#00aa88", [plain.colorOf(team), own.colorOf(team), plain.colorOf(bare), plain.colorOf(null), own.colorOf(null)].map(String).join("|"));
    Assert.areEqual("$.input.color", Assert.throws(() => Department.fromJson({ ...own.toJson(), color: "#FFF" }, "$.input"), JsonException).path);
    Assert.areEqual("color", Assert.throws(() => new Department("d1", "Design", "team", OrganizationParent.person, null, 0, "c", "u", "Pink"), ArgumentException).parameterName);
  }

  @TestMethod
  public validatesConstructorArguments(): void {
    Assert.throws(() => new Department(" ", "Design", "department", OrganizationParent.person, null, 0, "c", "u"), ArgumentException);
    Assert.areEqual("typeId", Assert.throws(() => new Department("d1", "Design", " ", OrganizationParent.person, null, 0, "c", "u"), ArgumentException).parameterName);
    Assert.throws(() => new Department("d1", "Design", "department", OrganizationParent.department(" "), null, 0, "c", "u"), ArgumentException);
    Assert.throws(() => new Department("d1", "Design", "department", OrganizationParent.person, " ", 0, "c", "u"), ArgumentException);
    Assert.throws(() => new Department("d1", "Design", "department", OrganizationParent.person, null, 0, " ", "u"), ArgumentException);
    Assert.throws(() => new Department("d1", "Design", "department", OrganizationParent.person, null, 0, "c", " "), ArgumentException);
    Assert.areEqual("parent", Assert.throws(() => new Department("d1", "Design", "department", OrganizationParent.department("d1"), null, 0, "c", "u"), ArgumentException).parameterName);
    Assert.isNotNull(new Department("d1", "Design", "department", OrganizationParent.teammate("d1"), null, 0, "c", "u"));
  }

  @TestMethod
  @TestData("")
  @TestData("   ")
  @TestData("Two\nlines")
  @TestData("Tab\there")
  public refusesANameThatIsBlankOrHasAControlCharacter(name: string): void {
    Assert.areEqual("name", Assert.throws(() => Department.validateName(name), ArgumentException).parameterName);
  }

  @TestMethod
  public takesANameOfUpTo100Characters(): void {
    Department.validateName("x".repeat(100));
    Department.validateName("R&D / Ops (EU)");

    Assert.throws(() => Department.validateName("x".repeat(101)), ArgumentException);
  }

  @TestMethod
  @TestData(-1)
  @TestData(1.5)
  @TestData(Number.NaN)
  public refusesAnOrderThatIsNotAWholeNumberFromZero(order: number): void {
    Assert.areEqual("order", Assert.throws(() => Department.validateOrder(order), ArgumentException).parameterName);
  }
}
