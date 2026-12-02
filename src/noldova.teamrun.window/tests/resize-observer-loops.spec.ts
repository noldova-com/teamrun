/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injector } from "@angular/core";
import { TestBed } from "@angular/core/testing";

describe("the ResizeObserver loop check", () => {
  it.fails("fails a test whose page sets off a ResizeObserver loop while its testing module is instantiated", async () => {
    TestBed.inject(Injector);
    const box = document.createElement("div");
    document.body.append(box);
    let width = 10;
    const observer = new ResizeObserver(() => {
      width += 10;
      box.style.width = `${width}px`;
    });
    const reported = new Promise<void>(resolve => {
      globalThis.addEventListener("error", () => resolve(), { once: true });
    });

    observer.observe(box);
    await reported;
    observer.disconnect();
    box.remove();
  });

  it("lets the next test configure its testing module, so a loop in one test fails only that test", () => {
    expect(() => TestBed.configureTestingModule({})).not.toThrow();
  });
});
