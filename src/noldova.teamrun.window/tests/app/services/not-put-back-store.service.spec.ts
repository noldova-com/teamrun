/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EventName, MethodName, NotPutBackList, type NotPutBackNotice } from "@noldova/teamrun.protocol";

import { NotPutBackStoreService } from "../../../src/app/services/not-put-back-store.service";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SampleNotices } from "../../fixtures/sample-notices.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("NotPutBackStoreService", () => {
  const menu = SampleNotices.of("Files not put back", ["menu.html"], "/work/trail-site");
  const map = SampleNotices.of("Files not put back", ["map.png"], "/work/shop");
  let context: FakeWindowPartContext;

  const answer = (...notices: readonly NotPutBackNotice[]): void => {
    context.answer(MethodName.NotPutBackList, () => new NotPutBackList(notices).toJson());
  };
  const pathsOf = (store: NotPutBackStoreService): readonly string[] =>
    ["/work/trail-site", "/work/shop/", "/work", null].map(t => store.ofFolder(t).map(u => u.path).join());

  beforeEach(() => {
    context = SampleData.createContext();
  });

  afterEach(() => NotPutBackStoreService.release(context));

  it("is one store per window part, which stops listening once released", () => {
    const store = NotPutBackStoreService.of(context);

    expect(NotPutBackStoreService.of(context)).toBe(store);
    NotPutBackStoreService.release(context);
    NotPutBackStoreService.release(context);
    context.emit(EventName.NotPutBackChanged, null);

    expect([context.events, context.count(MethodName.NotPutBackList)]).toEqual([[], 1]);
    expect(NotPutBackStoreService.of(context)).not.toBe(store);
  });

  it("reads the lines of every folder at once and again on a change", async () => {
    answer(menu, map);
    const store = NotPutBackStoreService.of(context);
    await Wait.until(() => expect(pathsOf(store)).toEqual([menu.path, map.path, "", ""]));

    answer(map);
    context.emit(EventName.NotPutBackChanged, null);

    await Wait.until(() => expect(pathsOf(store)).toEqual(["", map.path, "", ""]));
  });

  it("shows the first answer while a later read waits, and drops an older one that comes after a newer", async () => {
    const reads = [new DeferredResponse(), new DeferredResponse(), new DeferredResponse()];
    let asked = 0;
    context.answer(MethodName.NotPutBackList, () => reads[asked++]?.promise ?? null);
    const store = NotPutBackStoreService.of(context);
    store.read();
    store.read();

    reads[0]?.resolve(new NotPutBackList([menu]).toJson());
    await Wait.until(() => expect(pathsOf(store)[0]).toBe(menu.path));
    reads[2]?.resolve(new NotPutBackList([map]).toJson());
    await Wait.until(() => expect(pathsOf(store)[1]).toBe(map.path));
    reads[1]?.resolve(new NotPutBackList([menu]).toJson());
    for (let round = 0; round < 3; round++)
      await context.requestAsync(FakeWindowPartContext.qualify(MethodName.ProjectList), null);

    expect(pathsOf(store)).toEqual(["", map.path, "", ""]);
  });
});
