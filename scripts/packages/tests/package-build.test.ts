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

  it("never installs an archive an earlier build left, whose peers no longer match, before it packs that package anew", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.writePackage("a", [], 1);
    sample.writePackage("b", ["a"], 1);
    await sample.packStaleAsync("b", "a");

    assert.equal(await sample.buildAsync(), "@noldova/teamrun.a: built, @noldova/teamrun.b: built");
  });

  it("keeps installed, through the installs before later packages, every package it finds current, so that it reuses them", async () => {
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

  it("fails on a peer the root lacks or holds at another version, naming each, and passes over an optional one the root lacks", async () => {
    const sample = new BuildSample(process.env);
    samples.push(sample);
    sample.leaveRegistry();
    sample.writeInstalled("@example/newer", "0.1.0");
    sample.writeInstalled("@example/other", "0.0.21");
    sample.writePackage("a", [], 1, { "@example/lacking": "0.0.1", "@example/newer": ">=0.0.20 <0.1.0", "@example/optional": "0.0.1", "@example/other": "0.0.20" }, ["@example/optional", "@example/other"]);

    await assert.rejects(sample.buildAsync(), {
      message: "Installing @noldova/teamrun.a failed, since the root's node_modules doesn't hold what it asks for:\n"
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
