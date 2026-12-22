/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

test("finds no fault in an app that ends as it should", async () => {
  const app = new TeamRunApp();
  try {
    await app.startAsync();
  }
  finally {
    await app.closeAsync(false);
  }

  expect([app.closeFault, app.crashes]).toEqual([null, []]);
});

test("names the exit code of an app that ended with another one than 0", async () => {
  const app = new TeamRunApp();
  try {
    await app.startAsync();
    await app.electronApp.evaluate(electron => {
      electron.app.once("will-quit", () => electron.app.exit(7));
    });
  }
  finally {
    await app.closeAsync(false);
  }

  expect([app.closeFault, app.crashes]).toEqual(["the app exited with code 0x7", []]);
});

test("records where an app crashed at the end of its quit", async () => {
  const app = new TeamRunApp();
  try {
    await app.startAsync();
    await app.electronApp.evaluate(() => {
      process.once("exit", () => process.crash());
    });
  }
  finally {
    await app.closeAsync(false);
  }

  expect(app.closeFault).toMatch(/^the app (?:exited with code 0x[0-9a-f]+|was ended by SIG[A-Z]+)$/u);
  expect(app.crashes).toEqual([expect.stringMatching(/^code 0x[0-9a-f]+ at electron[^\n]*\+0x[0-9a-f]+\naddress: 0x[0-9a-f]+\nparameters: [^\n]+\nplaces in modules [^\n]+\n {2}\S/iu)]);
});

test("fails a spec that passed its own checks once its app exited with another code than 0", async ({ app }) => {
  test.fail();
  await app.startAsync();

  await app.electronApp.evaluate(electron => {
    electron.app.once("will-quit", () => electron.app.exit(7));
  });
});
