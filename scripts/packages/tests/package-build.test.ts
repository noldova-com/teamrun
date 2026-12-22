/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { BuildSample } from "./fixtures/build-sample.fixture.ts";

describe("PackageBuild", () => {
  const samples: BuildSample[] = [];

  afterEach(() => {
    for (const sample of samples.splice(0))
      sample.remove();
  });

  it("packs a package anew over the archive an earlier build left of it, and installs the new one", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.writePackage("a", [], 1);
    sample.writePackage("b", ["a"], 1);
    await sample.packStaleAsync("b", "a");

    assert.equal(await sample.buildAsync(), "@noldova/teamrun.a: built, @noldova/teamrun.b: built");
    assert.deepEqual(sample.readInstalled("b"), await sample.readPackedAsync("b"));
    assert.equal(sample.readInstalled("b").has("index.js"), true);
  });

  it("replaces a package's whole installed folder, so that a file its source no longer has is gone after the next build", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.writePackage("a", [], 1);
    sample.writeDeclaration("a", "more.d.ts");
    await sample.buildAsync();
    const first = sample.readInstalled("a");
    sample.removeDeclaration("a", "more.d.ts");
    await sample.buildAsync();

    assert.equal(first.has("api/more.d.ts"), true);
    assert.equal(sample.readInstalled("a").has("api/more.d.ts"), false);
    assert.deepEqual(sample.readInstalled("a"), await sample.readPackedAsync("a"));
  });

  it("fails before it compiles a package that has a field its own install doesn't handle, naming each", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.writePackage("a", [], 1);
    sample.writeFields("a", { bin: "index.js", optionalDependencies: {}, bundleDependencies: [], scripts: { build: "tsc", postinstall: "node index.js" } });

    await assert.rejects(sample.buildAsync(), {
      message: "src/noldova.teamrun.a/package.json has bin, optionalDependencies, bundleDependencies, scripts.postinstall, which the build's own install doesn't handle, "
        + "though npm does where the app installs the package. Teach PackageInstaller to handle it first."
    });
  });

  it("reuses the packages whose source and dependencies' archives stayed the same when it builds others again", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.writePackage("a", [], 1);
    sample.writePackage("b", ["a"], 1);
    sample.writePackage("d", ["a"], 1);
    sample.writePackage("c", ["d"], 1);
    await sample.buildAsync();
    sample.writePackage("b", ["a"], 2);

    assert.equal(await sample.rebuildAsync(["a"]), "a: built, b: built, c: reused, d: reused");
  });

  it("installs what it packs beside the packages the root holds, and asks no registry about them", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.leaveRegistry();
    sample.writeInstalled("@example/shared", "0.0.20");
    sample.writePackage("a", [], 1, { "@example/shared": ">=0.0.20 <0.1.0" });
    sample.writePackage("b", ["a"], 1, { "@example/shared": "0.0.20" });

    assert.equal(await sample.buildAsync(), "@noldova/teamrun.a: built, @noldova/teamrun.b: built");
    assert.equal(sample.isInstalled("@noldova/teamrun.b"), true);
  });

  it("fails before it compiles on a peer the root lacks or holds at another version, naming each, and passes over an optional one the root lacks", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.leaveRegistry();
    sample.writeInstalled("@example/newer", "0.1.0");
    sample.writeInstalled("@example/other", "0.0.21");
    sample.writePackage("a", [], 1, { "@example/lacking": "0.0.1", "@example/newer": ">=0.0.20 <0.1.0", "@example/optional": "0.0.1", "@example/other": "0.0.20" }, ["@example/optional", "@example/other"]);
    sample.writeSource("a", "export const value: number = \"text\";\n");

    await assert.rejects(sample.buildAsync(), {
      message: "@noldova/teamrun.a can't be built, since the root's node_modules doesn't hold what it asks for:\n"
        + "  @example/lacking 0.0.1, and it holds none\n  @example/newer >=0.0.20 <0.1.0, and it holds 0.1.0\n  @example/other 0.0.20, and it holds 0.0.21"
    });
  });

  it("takes out an installed TeamRun package the checkout no longer has, and keeps a workspace's link and every other package", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.writeInstalled("@noldova/teamrun.gone", "0.0.1");
    sample.writeInstalled("@noldova/context.core", "0.0.1");
    sample.linkInstalled("@noldova/teamrun.workspace");
    sample.writePackage("a", [], 1);
    await sample.buildAsync();

    assert.deepEqual(["@noldova/teamrun.gone", "@noldova/context.core", "@noldova/teamrun.workspace", "@noldova/teamrun.a"].map(t => sample.isInstalled(t)), [false, true, true, true]);
  });
});
