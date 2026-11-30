/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { EventName } from "@noldova/teamrun.protocol";

import { EngineResync } from "../../../src/app/services/engine-resync";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ResyncListener } from "../../fixtures/resync-listener.fixture";

describe("EngineResync", () => {
  it("calls each listener of its window when the engine asks for a resync or the window requests one, and stops once unsubscribed", () => {
    const context = new FakeWindowPartContext();
    const other = new FakeWindowPartContext();
    const heard: string[] = [];
    const first = EngineResync.on(context, () => heard.push("first"));
    EngineResync.on(context, () => heard.push("second"));
    EngineResync.on(other, () => heard.push("other"));

    context.emit(EventName.StateResyncRequested, null);
    EngineResync.request(context);
    first();
    context.emit(EventName.StateResyncRequested, null);
    EngineResync.request(context);

    expect(heard).toEqual(["first", "second", "first", "second", "second", "second"]);
  });

  it("calls the same listener once for each time it subscribed, and unsubscribes each on its own", () => {
    const context = new FakeWindowPartContext();
    const listener = new ResyncListener();
    const once = EngineResync.on(context, listener.hear);
    EngineResync.on(context, listener.hear);

    EngineResync.request(context);
    const twice = listener.heard;
    once();
    EngineResync.request(context);

    expect([twice, listener.heard]).toEqual([2, 3]);
  });

  it("calls a listener subscribed during a resync only from the next one", () => {
    const context = new FakeWindowPartContext();
    const late = new ResyncListener();
    EngineResync.on(context, () => EngineResync.on(context, late.hear));

    EngineResync.request(context);
    const first = late.heard;
    EngineResync.request(context);

    expect([first, late.heard]).toEqual([0, 1]);
  });

  it("does nothing when a window with no listeners requests a resync", () => {
    const context = new FakeWindowPartContext();
    const listener = new ResyncListener();
    EngineResync.on(new FakeWindowPartContext(), listener.hear);

    EngineResync.request(context);

    expect(listener.heard).toBe(0);
  });
});
