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
import { afterEach, describe, it } from "node:test";

import { InstallPlatform } from "../install-platform.ts";
import { OptionalPackages } from "../optional-packages.ts";

const LINUX: InstallPlatform = new InstallPlatform("linux", "x64", "glibc");

const folders: string[] = [];

const rootWith = (packages: Readonly<Record<string, unknown>>, installed: readonly string[] = []): string => {
  const root = mkdtempSync(path.join(tmpdir(), "optional-packages-"));
  folders.push(root);
  writeFileSync(path.join(root, "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages }));
  for (const location of installed) {
    mkdirSync(path.join(root, location), { recursive: true });
    writeFileSync(path.join(root, location, "package.json"), "{}");
  }
  return root;
};

const leftOut = (root: string, platform: InstallPlatform = LINUX): readonly string[] => new OptionalPackages(root, platform).findLeftOut().map(t => t.toString());

describe("OptionalPackages", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("finds the missing packages for each system, processor and C library, and none for another", () => {
    const programs = new Map<string, Readonly<Record<string, unknown>>>([
      ["darwin-x64", { os: ["darwin"], cpu: ["x64"] }],
      ["linux-x64", { os: ["linux"], cpu: ["x64"], libc: ["glibc"] }],
      ["linux-x64-musl", { os: ["linux"], cpu: ["x64"], libc: ["musl"] }],
      ["linux-arm64", { os: ["linux"], cpu: ["arm64"], libc: ["glibc"] }],
      ["win32-arm64", { os: ["win32"], cpu: ["arm64"] }],
      ["unknown", { cpu: ["!x64", "!arm64"] }]
    ]);
    const root = rootWith({
      "": { dependencies: { tool: "1.0.0" } },
      "node_modules/tool": { version: "1.0.0", optionalDependencies: Object.fromEntries([...programs.keys()].map(t => [`tool-${t}`, "1.0.0"])) },
      ...Object.fromEntries([...programs].map(([name, fields]) => [`node_modules/tool-${name}`, { version: "1.0.0", optional: true, ...fields }]))
    });

    const found = [LINUX, new InstallPlatform("linux", "x64", "musl"), new InstallPlatform("linux", "arm64", "glibc"), new InstallPlatform("darwin", "x64"),
      new InstallPlatform("win32", "arm64"), new InstallPlatform("win32", "x64"), new InstallPlatform("aix", "ppc64")].map(t => leftOut(root, t));

    assert.deepEqual(found, [["tool-linux-x64@1.0.0"], ["tool-linux-x64-musl@1.0.0"], ["tool-linux-arm64@1.0.0"], ["tool-darwin-x64@1.0.0"], ["tool-win32-arm64@1.0.0"], [], ["tool-unknown@1.0.0"]]);
  });

  it("passes over an installed package, and over a missing one that isn't optional, which npm ci fails on itself", () => {
    const root = rootWith({
      "": { dependencies: { needed: "1.0.0" }, optionalDependencies: { helper: "1.0.0", other: "2.0.0" } },
      "node_modules/helper": { version: "1.0.0", optional: true },
      "node_modules/needed": { version: "1.0.0" },
      "node_modules/other": { version: "2.0.0", optional: true }
    }, ["node_modules/helper"]);

    assert.deepEqual(leftOut(root), ["other@2.0.0"]);
  });

  it("passes over a package that names no system when only a package for another system needs it, and finds one a fitting package needs beside it or in a folder above", () => {
    const root = rootWith({
      "": {},
      "src": { devDependencies: { tool: "1.0.0" } },
      "node_modules/tool": { version: "1.0.0", dev: true, optionalDependencies: { "tool-linux": "1.0.0", "tool-wasm": "1.0.0" } },
      "node_modules/tool-linux": { version: "1.0.0", os: ["linux"], optional: true, dependencies: { runtime: "2.0.0", shared: "3.0.0" } },
      "node_modules/tool-linux/node_modules/runtime": { version: "2.0.0", optional: true },
      "node_modules/tool-wasm": { version: "1.0.0", cpu: ["wasm32"], optional: true, dependencies: { runtime: "1.0.0" } },
      "node_modules/runtime": { version: "1.0.0", optional: true },
      "node_modules/shared": { version: "3.0.0", optional: true }
    }, ["node_modules/tool-linux"]);

    assert.deepEqual(leftOut(root), ["shared@3.0.0", "runtime@2.0.0"]);
  });

  it("finds nothing missing in this repository's own install", () => {
    assert.deepEqual(leftOut(path.resolve(import.meta.dirname, "..", "..", ".."), InstallPlatform.current()), []);
  });
});

describe("InstallPlatform", () => {
  it("reads a list of systems as npm does: one it names, any, or all but those it refuses", () => {
    const named: readonly unknown[] = [undefined, "any", ["any"], "linux", ["darwin", "linux"], ["darwin"], ["!linux"], ["!darwin"], ["!darwin", "linux"], ["!darwin", "win32"]];

    assert.deepEqual(named.map(t => LINUX.fits(t, undefined, undefined)), [true, true, true, true, true, false, false, true, true, false]);
  });

  it("fits no package for a C library on a system without one", () => {
    assert.deepEqual([["glibc"], ["!musl"]].map(t => new InstallPlatform("darwin", "arm64").fits(undefined, undefined, t)), [false, false]);
  });
});
