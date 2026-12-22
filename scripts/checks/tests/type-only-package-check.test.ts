/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import "@noldova/context.core";

import { PackagedApp } from "./fixtures/packaged-app.fixture.ts";

const typeOnly = { typeOnlyPeers: { "agent@1.0.0": { peers: ["@sample/types"], reason: "Its declarations name it." } } };

describe("TypeOnlyPackageCheck", () => {
  let app: PackagedApp | null = null;

  afterEach(async () => {
    await app?.removeAsync();
    app = null;
  });

  it("passes a package that only a peer dependency brings", async () => {
    app = await PackagedApp.createAsync(typeOnly, {
      "": { dependencies: { agent: "1.0.0" } },
      "node_modules/agent": { version: "1.0.0", peerDependencies: { "@sample/types": ">=1.0.0" } },
      "node_modules/@sample/types": { version: "1.0.0", peer: true }
    });
    const output = await app.checkAsync();

    assert.equal(output.passed, true);
    assert.equal(output.text, "Packages the app takes only types from: 1.\n");
  });

  it("passes a package the app doesn't install", async () => {
    app = await PackagedApp.createAsync(typeOnly, { "node_modules/other-types": { version: "1.0.0" } });

    assert.equal((await app.checkAsync()).passed, true);
  });

  it("passes an app that names no package", async () => {
    app = await PackagedApp.createAsync({}, { "node_modules/@sample/types": { version: "1.0.0" } });

    assert.equal((await app.checkAsync()).passed, true);
  });

  it("fails a package that is a dependency again, naming who brings it", async () => {
    app = await PackagedApp.createAsync(typeOnly, {
      "": { dependencies: { "@sample/types": "1.0.0" } },
      "node_modules/agent": { version: "1.0.0", peerDependencies: { "@sample/types": ">=1.0.0" } },
      "node_modules/@sample/providers": { version: "1.0.0", dependencies: { "@sample/types": "1.0.0" } },
      "node_modules/helper": { version: "1.0.0", optionalDependencies: { "@sample/types": "1.0.0" } },
      "node_modules/@sample/types": { version: "1.0.0" }
    });
    const output = await app.checkAsync();

    assert.equal(output.passed, false);
    assert.equal(output.text, "app/package-lock.json: @sample/types is a dependency of the app, @sample/providers, helper, so the app ships it, but app/package.json names it in desktop.packaging.typeOnlyPeers "
      + "as a package the app takes only types from; a package that needs its types only names it in its devDependencies.\n"
      + "Packages the app takes only types from: 1.\n");
  });

  it("fails a second copy that a dependency brings beside the peer's", async () => {
    app = await PackagedApp.createAsync(typeOnly, {
      "node_modules/helper": { version: "1.0.0", dependencies: { "@sample/types": "0.9.0" } },
      "node_modules/helper/node_modules/@sample/types": { version: "0.9.0" },
      "node_modules/@sample/types": { version: "1.0.0", peer: true }
    });
    const output = await app.checkAsync();

    assert.equal(output.passed, false);
  });
});
