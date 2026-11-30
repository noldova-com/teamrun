/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { BrowserAvailability } from "../../../src/app/services/browser-availability";
import { Resources } from "../../../src/resources";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";

describe("BrowserAvailability", () => {
  it("says the browser is off for a window it doesn't watch", () => {
    const context = new FakeWindowPartContext();
    context.changeDependency(Resources.browserModuleId, true);

    expect(BrowserAvailability.isActive(context)).toBe(false);
  });

  it("starts from the browser module's state and follows its changes, but not other modules'", () => {
    const context = new FakeWindowPartContext();
    context.changeDependency(Resources.browserModuleId, true);
    BrowserAvailability.register(context);
    const started = BrowserAvailability.isActive(context);

    context.changeDependency("terminal", false);
    const otherModule = BrowserAvailability.isActive(context);
    context.changeDependency(Resources.browserModuleId, false);

    expect([started, otherModule, BrowserAvailability.isActive(context)]).toEqual([true, true, false]);
    BrowserAvailability.release(context);
  });

  it("stops listening and forgets the window once released", () => {
    const context = new FakeWindowPartContext();
    BrowserAvailability.register(context);
    context.changeDependency(Resources.browserModuleId, true);
    const before = [BrowserAvailability.isActive(context), context.dependencyListeners.size];

    BrowserAvailability.release(context);
    BrowserAvailability.release(context);
    context.changeDependency(Resources.browserModuleId, true);

    expect([before, BrowserAvailability.isActive(context), context.dependencyListeners.size]).toEqual([[true, 1], false, 0]);
  });
});
