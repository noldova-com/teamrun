/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import "@noldova/context.core";

import type { IBrowserOptions } from "../interfaces/i-browser-options.ts";
import type { ITestBrowser } from "../interfaces/i-test-browser.ts";
import type { ITestBrowserConfig } from "../interfaces/i-test-browser-config.ts";
import { UncappedFrames } from "../uncapped-frames.ts";

class TestBrowser implements ITestBrowser {
  public readonly options: IBrowserOptions;

  public constructor(options: IBrowserOptions) {
    this.options = options;
  }
}

describe("UncappedFrames", () => {
  const plugin = new UncappedFrames(options => new TestBrowser(options));

  it("starts the test browser without a frame-rate limit and keeps the provider's other options", () => {
    const given = { contextOptions: { colorScheme: null }, launchOptions: { args: ["--mute-audio"], channel: "chromium" } };
    const config: ITestBrowserConfig<TestBrowser> = { test: { browser: { provider: new TestBrowser(given) } } };
    plugin.config(config);

    assert.deepEqual(config.test?.browser?.provider?.options,
      { contextOptions: { colorScheme: null }, launchOptions: { args: ["--mute-audio", "--disable-frame-rate-limit"], channel: "chromium" } });
  });

  it("puts a new provider in place, since Vitest copies its configuration while a provider keeps the options it was made with", () => {
    const given = new TestBrowser({});
    const config: ITestBrowserConfig<TestBrowser> = { test: { browser: { provider: given } } };
    plugin.config(config);

    assert.notEqual(config.test?.browser?.provider, given);
    assert.deepEqual([given.options, config.test?.browser?.provider?.options], [{}, { launchOptions: { args: ["--disable-frame-rate-limit"] } }]);
  });

  it("leaves a configuration alone that has no browser provider, as Vitest's root configuration has none", () => {
    for (const config of [{}, { test: {} }, { test: { browser: {} } }]) {
      const before = structuredClone(config);
      plugin.config(config);
      assert.deepEqual(config, before);
    }
  });
});
