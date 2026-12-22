/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, describe, it } from "node:test";

import "@noldova/context.core";

import { TypeOnlyPackageCheck } from "../type-only-package-check.ts";

const folders: string[] = [];

const runWith = async (packaging: unknown, packages: Readonly<Record<string, unknown>>): Promise<{ passed: boolean; text: string }> => {
  const root = mkdtempSync(path.join(tmpdir(), "type-only-"));
  folders.push(root);
  mkdirSync(path.join(root, "app"));
  writeFileSync(path.join(root, "app", "package.json"), JSON.stringify({ desktop: { packaging } }));
  writeFileSync(path.join(root, "app", "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages }));
  let text = "";
  const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
  const passed = await new TypeOnlyPackageCheck(root).runAsync(output);
  return { passed, text };
};

const typeOnly = { typeOnlyPeers: { "agent@1.0.0": { peers: ["@sample/types"], reason: "Its declarations name it." } } };

describe("TypeOnlyPackageCheck", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("passes a package that only a peer dependency brings", async () => {
    const { passed, text } = await runWith(typeOnly, {
      "": { dependencies: { agent: "1.0.0" } },
      "node_modules/agent": { version: "1.0.0", peerDependencies: { "@sample/types": ">=1.0.0" } },
      "node_modules/@sample/types": { version: "1.0.0", peer: true }
    });

    assert.equal(passed, true);
    assert.equal(text, "Packages the app takes only types from: 1.\n");
  });

  it("passes a package the app doesn't install, and an app that names none", async () => {
    assert.equal((await runWith(typeOnly, { "node_modules/other-types": { version: "1.0.0" } })).passed, true);
    assert.equal((await runWith({}, { "node_modules/@sample/types": { version: "1.0.0" } })).passed, true);
  });

  it("fails a package that is a dependency again, naming who brings it", async () => {
    const { passed, text } = await runWith(typeOnly, {
      "": { dependencies: { "@sample/types": "1.0.0" } },
      "node_modules/agent": { version: "1.0.0", peerDependencies: { "@sample/types": ">=1.0.0" } },
      "node_modules/@sample/providers": { version: "1.0.0", dependencies: { "@sample/types": "1.0.0" } },
      "node_modules/helper": { version: "1.0.0", optionalDependencies: { "@sample/types": "1.0.0" } },
      "node_modules/@sample/types": { version: "1.0.0" }
    });

    assert.equal(passed, false);
    assert.equal(text, "app/package-lock.json: @sample/types is a dependency of the app, @sample/providers, helper, so the app ships it, but app/package.json names it in desktop.packaging.typeOnlyPeers "
      + "as a package the app takes only types from; a package that needs its types only names it in its devDependencies.\n"
      + "Packages the app takes only types from: 1.\n");
  });

  it("fails a second copy that a dependency brings beside the peer's", async () => {
    const { passed } = await runWith(typeOnly, {
      "node_modules/helper": { version: "1.0.0", dependencies: { "@sample/types": "0.9.0" } },
      "node_modules/helper/node_modules/@sample/types": { version: "0.9.0" },
      "node_modules/@sample/types": { version: "1.0.0", peer: true }
    });

    assert.equal(passed, false);
  });
});
