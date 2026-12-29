/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { Department, EventName, MethodName, Organization, OrganizationIdParams, OrganizationParent, Resources as ProtocolResources, TeammatePlacement } from "@noldova/teamrun.protocol";

import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("OrganizationCatalog", () => {
  const organizationOf = (...names: readonly string[]): Organization =>
    SampleData.organizationOf(names.map((t, i) => new Department(t, t, "department", OrganizationParent.person, null, i, "c", "u")), []);
  const named = (id: string, order: number, createdAt: string): Organization =>
    new Organization(id, id, null, order, createdAt, createdAt, [SampleData.departmentType], [], []);
  const namesOf = (catalog: OrganizationCatalog): string =>
    catalog.organizations().map(t => `${t.id}:${t.departments.map(u => u.name).join("+")}`).join(",");
  let context: FakeWindowPartContext;

  afterEach(() => {
    OrganizationCatalog.release(context);
  });

  it("is one catalog per window part and starts from the organizations the runtime lists, by order and then creation", async () => {
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => [named("late", 1, "2"), named("b", 0, "3"), named("a", 1, "1")].map(t => t.toJson()));
    const catalog = OrganizationCatalog.of(context);

    expect(catalog).toBe(OrganizationCatalog.of(context));
    expect(namesOf(catalog)).toBe("");
    await Wait.until(() => expect(namesOf(catalog)).toBe("b:,a:,late:"));
    expect([context.count(MethodName.OrganizationList), catalog.loadError()]).toEqual([1, null]);
  });

  it("puts each change event's whole organization in place of the one with its id, adds a new one, and drops a removed one", async () => {
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => [organizationOf("Design").toJson(), named("second", 1, "c").toJson()]);
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(catalog.organizations().length).toBe(2));

    context.emit(EventName.OrganizationChanged, organizationOf("Design", "Web").toJson());
    context.emit(EventName.OrganizationChanged, named("third", 2, "c").toJson());
    const changed = namesOf(catalog);
    context.emit(EventName.OrganizationRemoved, new OrganizationIdParams("second").toJson());
    context.emit(EventName.OrganizationRemoved, new OrganizationIdParams("never").toJson());

    expect([changed, namesOf(catalog)]).toEqual(["my-organization:Design+Web,second:,third:", "my-organization:Design+Web,third:"]);
  });

  it("holds a moved organization's place while the runtime renumbers the others, lists the runtime's order once it answers, and the old order when the move fails", async () => {
    let listed = [named("a", 0, "1"), named("b", 1, "2"), named("c", 2, "3")];
    const answers = [new DeferredResponse(), new DeferredResponse()];
    let asked = 0;
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => listed.map(t => t.toJson()))
      .answer(MethodName.OrganizationMove, () => answers[asked++]?.promise ?? null);
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(namesOf(catalog)).toBe("a:,b:,c:"));

    const moving = catalog.moveAsync("c", 0);
    const held = namesOf(catalog);
    context.emit(EventName.OrganizationChanged, named("c", 0, "3").toJson());
    const partly = namesOf(catalog);
    listed = [named("c", 0, "3"), named("a", 1, "1"), named("b", 2, "2")];
    answers[0]?.resolve(null);
    await moving;
    const moved = namesOf(catalog);
    context.emit(EventName.OrganizationChanged, named("a", 5, "1").toJson());
    const followed = namesOf(catalog);
    const failing = catalog.moveAsync("b", 0);
    const tried = namesOf(catalog);
    answers[1]?.reject(new RuntimeRequestException(FailureCode.Internal, "Gone."));
    await failing;

    expect([held, partly, moved, followed, tried]).toEqual(["c:,a:,b:", "c:,a:,b:", "c:,a:,b:", "c:,b:,a:", "b:,c:,a:"]);
    expect([namesOf(catalog), context.count(MethodName.OrganizationMove)]).toEqual(["c:,a:,b:", 2]);
    expect(context.parametersOf(MethodName.OrganizationMove)).toEqual({ organizationId: "c", order: 0 });
  });

  it("keeps a later move's place when an earlier move's answer comes in first, and lists the runtime's order once the later one answers", async () => {
    let listed = [named("a", 0, "1"), named("b", 1, "2"), named("c", 2, "3")];
    const answers = [new DeferredResponse(), new DeferredResponse()];
    let asked = 0;
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => listed.map(t => t.toJson()))
      .answer(MethodName.OrganizationMove, () => answers[asked++]?.promise ?? null);
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(namesOf(catalog)).toBe("a:,b:,c:"));

    const first = catalog.moveAsync("c", 0);
    const second = catalog.moveAsync("a", 2);
    const held = namesOf(catalog);
    listed = [named("c", 0, "3"), named("a", 1, "1"), named("b", 2, "2")];
    answers[0]?.resolve(null);
    await first;
    const between = namesOf(catalog);
    listed = [named("c", 0, "3"), named("b", 1, "2"), named("a", 2, "1")];
    answers[1]?.resolve(null);
    await second;

    expect([held, between, namesOf(catalog)]).toEqual(["c:,b:,a:", "c:,b:,a:", "c:,b:,a:"]);
    expect(context.count(MethodName.OrganizationMove)).toBe(2);
  });

  it("shows a teammate or department at its new place among its siblings at once, sends the move with its parent, lists the organizations again, and keeps the runtime's tree when the move fails", async () => {
    const tree = SampleData.organizationOf([new Department("a", "A", "department", OrganizationParent.person, null, 0, "c", "u"),
      new Department("b", "B", "department", OrganizationParent.person, null, 1, "c", "u"), new Department("c", "C", "department", OrganizationParent.department("a"), null, 0, "c", "u")],
    [new TeammatePlacement("x", OrganizationParent.person, 0), new TeammatePlacement("y", OrganizationParent.person, 1), new TeammatePlacement("z", OrganizationParent.department("a"), 0)]);
    const move = new DeferredResponse();
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => [tree.toJson()])
      .answer(MethodName.TeammatePlace, () => move.promise).fail(MethodName.DepartmentMove, "Gone.");
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(catalog.organizations()).toHaveLength(1));
    const shown = (): string => {
      const organization = catalog.organizations()[0];
      return [...organization?.departments.map(t => `${t.id}${t.order}`) ?? [], ...organization?.placements.map(t => `${t.teammateId}${t.order}`) ?? []].join(",");
    };

    const placing = catalog.placeTeammateAsync(tree.id, "y", 0);
    const placed = shown();
    move.resolve(null);
    await placing;
    const moving = catalog.moveDepartmentAsync(tree.id, "b", 0);
    const moved = shown();
    await moving;
    await catalog.placeTeammateAsync(tree.id, "nobody", 0);
    await catalog.moveDepartmentAsync("elsewhere", "a", 0);

    expect([placed, moved]).toEqual(["a0,c0,b1,y0,z0,x1", "c0,b0,a1,x0,z0,y1"]);
    expect([shown(), context.count(MethodName.TeammatePlace), context.count(MethodName.DepartmentMove), context.count(MethodName.OrganizationList)])
      .toEqual(["a0,c0,b1,x0,z0,y1", 1, 1, 3]);
    expect(context.parametersOf(MethodName.TeammatePlace))
      .toEqual({ organizationId: tree.id, teammateId: "y", parent: { kind: "Person", id: null }, order: 0 });
    expect(context.lines).toEqual([Resources.formatOrganizationActionFailed("RuntimeRequestException: Gone.")]);
  });

  it("shows a teammate and a department under the parent they are moved to at once, and sends that parent", async () => {
    const tree = SampleData.organizationOf([new Department("a", "A", "department", OrganizationParent.person, null, 0, "c", "u"),
      new Department("b", "B", "department", OrganizationParent.person, null, 1, "c", "u")], [new TeammatePlacement("x", OrganizationParent.person, 0),
      new TeammatePlacement("y", OrganizationParent.department("a"), 0)]);
    const placing = new DeferredResponse();
    const moving = new DeferredResponse();
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => [tree.toJson()])
      .answer(MethodName.TeammatePlace, () => placing.promise).answer(MethodName.DepartmentMove, () => moving.promise);
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(catalog.organizations()).toHaveLength(1));
    const under = OrganizationParent.department("a");

    await catalog.placeTeammateAsync(tree.id, "nobody", 0, under);
    await catalog.moveDepartmentAsync(tree.id, "gone", 0, under);
    const moves = [catalog.placeTeammateAsync(tree.id, "x", 0, under), catalog.moveDepartmentAsync(tree.id, "b", 0, under)];
    const shown = catalog.organizations()[0];
    placing.resolve(null);
    moving.resolve(null);
    await Promise.all(moves);

    expect([shown?.placementsUnder(under).map(t => [t.teammateId, t.order]), shown?.departmentsUnder(under).map(t => [t.id, t.order])]).toEqual([[["x", 0], ["y", 1]], [["b", 0]]]);
    expect([context.parametersOf(MethodName.TeammatePlace), context.parametersOf(MethodName.DepartmentMove)])
      .toEqual([{ organizationId: tree.id, teammateId: "x", parent: under.toJson(), order: 0 }, { organizationId: tree.id, departmentId: "b", parent: under.toJson(), order: 0 }]);
  });

  it("closes a removed organization's view, and for the default organization its view under the old instance too", async () => {
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => [organizationOf("Design").toJson(), named("second", 1, "c").toJson()]);
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(catalog.organizations().length).toBe(2));

    context.emit(EventName.OrganizationRemoved, new OrganizationIdParams("second").toJson());
    const second = [...context.closedDocuments];
    context.emit(EventName.OrganizationRemoved, new OrganizationIdParams(ProtocolResources.defaultOrganizationId).toJson());

    expect(second).toEqual([{ name: Resources.organizationDocumentName, instance: "second" }]);
    expect(context.closedDocuments.slice(1)).toEqual([{ name: Resources.organizationDocumentName, instance: ProtocolResources.defaultOrganizationId },
      { name: Resources.organizationDocumentName, instance: Resources.organizationOldDocumentInstance }]);
  });

  it("reads the organizations again after a resync rather than trusting the events it may have missed", async () => {
    let listed = organizationOf("Design");
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => [listed.toJson()]);
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(namesOf(catalog)).toBe("my-organization:Design"));

    listed = organizationOf("Design", "Web");
    context.emit(EventName.StateResyncRequested, null);

    await Wait.until(() => expect(namesOf(catalog)).toBe("my-organization:Design+Web"));
    expect(context.count(MethodName.OrganizationList)).toBe(2);
  });

  it("keeps a change event that arrives while a listing is on its way over the older listing", async () => {
    let answer: () => Promise<JsonValue> = () => Promise.resolve([]);
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => answer());
    const catalog = OrganizationCatalog.of(context);
    await catalog.reload();
    const listing = new DeferredResponse();
    answer = () => listing.promise;

    const loading = catalog.reload();
    context.emit(EventName.OrganizationChanged, organizationOf("Newer").toJson());
    listing.resolve([organizationOf("Older").toJson()]);
    await loading;

    expect(namesOf(catalog)).toBe("my-organization:Newer");
  });

  it("keeps the rest of a listing on its way when another organization changes, is added or is removed meanwhile", async () => {
    let answer: () => Promise<JsonValue> = () => Promise.resolve([]);
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => answer());
    const catalog = OrganizationCatalog.of(context);
    await catalog.reload();
    const listing = new DeferredResponse();
    answer = () => listing.promise;

    const loading = catalog.reload();
    context.emit(EventName.OrganizationChanged, named("second", 1, "c").toJson());
    context.emit(EventName.OrganizationChanged, named("third", 2, "c").toJson());
    context.emit(EventName.OrganizationRemoved, new OrganizationIdParams("gone").toJson());
    listing.resolve([organizationOf("Design").toJson(), named("second", 9, "c").toJson(), named("gone", 3, "c").toJson()]);
    await loading;

    expect(namesOf(catalog)).toBe("my-organization:Design,second:,third:");
    expect(catalog.organizations().find(t => t.id === "second")?.order).toBe(1);
  });

  it("says why the listing failed, the runtime's request, an organization it can't read or one that fails its own checks, and clears the failure once a listing succeeds", async () => {
    context = new FakeWindowPartContext().fail(MethodName.OrganizationList, "The runtime is gone.");
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(catalog.loadError()).toBe("The runtime is gone."));
    context.answer(MethodName.OrganizationList, () => [{ id: "broken" }]);
    await catalog.reload();
    const unreadable = catalog.loadError();
    const invalid = { ...organizationOf("Design").toJson(), placements: [new TeammatePlacement("alice", OrganizationParent.department("gone"), 0).toJson()] };
    context.answer(MethodName.OrganizationList, () => [invalid]);
    await catalog.reload();
    const unchecked = catalog.loadError();
    context.answer(MethodName.OrganizationList, () => [organizationOf("Design").toJson()]);

    context.emit(EventName.StateResyncRequested, null);

    await Wait.until(() => expect(catalog.loadError()).toBeNull());
    expect(unreadable).toEqual(expect.any(String));
    expect(() => Organization.fromJson({ id: "broken" })).toThrow(unreadable ?? "no message");
    expect(unchecked).toEqual(expect.any(String));
    expect(() => Organization.fromJson(invalid)).toThrow(unchecked ?? "no message");
    expect(namesOf(catalog)).toBe("my-organization:Design");
  });

  it("rethrows a failure that isn't the listing's own, such as a fault in the code, and leaves the load error alone", async () => {
    let answer: () => JsonValue = () => [organizationOf("Design").toJson()];
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => answer());
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(namesOf(catalog)).toBe("my-organization:Design"));
    answer = () => {
      throw new TypeError("A fault in the code.");
    };

    await expect(catalog.reload()).rejects.toThrow(TypeError);
    expect([catalog.loadError(), namesOf(catalog)]).toEqual([null, "my-organization:Design"]);
  });

  it("says a listing that isn't a list is one, and keeps the organizations it had", async () => {
    let answer: JsonValue = [organizationOf("Design").toJson()];
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => answer);
    const catalog = OrganizationCatalog.of(context);
    await Wait.until(() => expect(namesOf(catalog)).toBe("my-organization:Design"));
    answer = organizationOf("Web").toJson();

    await catalog.reload();

    expect([catalog.loadError(), namesOf(catalog)]).toEqual([Resources.formatListNotArray("object"), "my-organization:Design"]);
  });

  it("shows why a listing failed after another change landed, keeping that change, and drops a listing that ends after the catalog is released", async () => {
    let answer: () => Promise<JsonValue> = () => Promise.resolve([]);
    context = new FakeWindowPartContext().answer(MethodName.OrganizationList, () => answer());
    const catalog = OrganizationCatalog.of(context);
    await catalog.reload();
    const failing = new DeferredResponse();
    const late = new DeferredResponse();
    answer = () => failing.promise;

    const failed = catalog.reload();
    context.emit(EventName.OrganizationChanged, organizationOf("Newer").toJson());
    failing.reject(new RuntimeRequestException(FailureCode.Internal, "Too late."));
    await failed;
    answer = () => late.promise;
    const released = catalog.reload();
    OrganizationCatalog.release(context);
    late.resolve([organizationOf("Released").toJson()]);
    await released;
    context.emit(EventName.OrganizationChanged, organizationOf("After").toJson());

    expect([catalog.loadError(), namesOf(catalog)]).toEqual(["Too late.", "my-organization:Newer"]);
    expect(OrganizationCatalog.of(context)).not.toBe(catalog);
  });
});
