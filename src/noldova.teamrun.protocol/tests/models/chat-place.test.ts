/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatPlace, OrganizationParent, Resources } from "@noldova/teamrun.protocol";

@TestClass
export class ChatPlaceTests {
  @TestMethod
  public roundTripsAUnitOrATeammatePlaceThroughJson(): void {
    const unit = new ChatPlace("org-1", OrganizationParent.department("d1"));
    const teammate = ChatPlace.fromJson({ organizationId: "org-1", parent: { kind: "Teammate", id: "grok" } });

    Assert.areEqual(JSON.stringify({ organizationId: "org-1", parent: { kind: "Department", id: "d1" } }), JSON.stringify(unit.toJson()));
    Assert.isTrue(ChatPlace.fromJson(unit.toJson()).equals(unit));
    Assert.isTrue(teammate.parent.equals(OrganizationParent.teammate("grok")));
    Assert.isFalse(teammate.equals(unit));
    Assert.isFalse(unit.equals(new ChatPlace("org-2", OrganizationParent.department("d1"))));
  }

  @TestMethod
  public refusesThePersonAsAPlaceAndABlankOrganization(): void {
    const person = Assert.throws(() => new ChatPlace("org-1", OrganizationParent.person), ArgumentException);

    Assert.isTrue(person.message.startsWith(Resources.chatPlaceUnderPerson), person.message);
    Assert.throws(() => ChatPlace.fromJson({ organizationId: "org-1", parent: { kind: "Person", id: null } }), ArgumentException);
    Assert.throws(() => new ChatPlace(" ", OrganizationParent.department("d1")), ArgumentException);
  }

  @TestMethod
  public reportsAMalformedPlaceAtItsPath(): void {
    Assert.areEqual("$.organizationId", Assert.throws(() => ChatPlace.fromJson({ organizationId: " ", parent: { kind: "Teammate", id: "grok" } }),
      JsonException).path);
    Assert.areEqual("$.parent", Assert.throws(() => ChatPlace.fromJson({ organizationId: "org-1" }), JsonException).path);
    Assert.areEqual("$.parent.kind", Assert.throws(() => ChatPlace.fromJson({ organizationId: "org-1", parent: { kind: "Unit", id: "d1" } }),
      JsonException).path);
  }
}
