/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IBrowserOptions } from "./interfaces/i-browser-options.ts";
import type { ITestBrowser } from "./interfaces/i-test-browser.ts";
import type { ITestBrowserConfig } from "./interfaces/i-test-browser-config.ts";

export class UncappedFrames<T extends ITestBrowser> {
  private static readonly NAME: string = "noldova-uncapped-frames";
  private static readonly SWITCH: string = "--disable-frame-rate-limit";

  private readonly create: (options: IBrowserOptions) => T;

  public readonly name: string = UncappedFrames.NAME;
  public readonly config: (config: ITestBrowserConfig<T>) => void = config => {
    const browser = config.test?.browser;
    if (Object.isUndefined(browser?.provider))
      return;
    const { options } = browser.provider;
    const args = [...options.launchOptions?.args ?? [], UncappedFrames.SWITCH];
    browser.provider = this.create({ ...options, launchOptions: { ...options.launchOptions, args } });
  };

  public constructor(create: (options: IBrowserOptions) => T) {
    this.create = create;
  }
}
