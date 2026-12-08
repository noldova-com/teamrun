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
});
