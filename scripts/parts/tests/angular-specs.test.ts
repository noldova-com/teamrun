/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import "@noldova/context.core";

import { JsonFields } from "../../totals/json-fields.ts";
import { AngularSpecs } from "../angular-specs.ts";
import { SpecPart } from "../spec-part.ts";

describe("AngularSpecs", () => {
  const repository = path.resolve(import.meta.dirname, "..", "..", "..");
  const source = path.join(repository, "src");

  it("runs every Angular spec of this repository in exactly one of the parts the workflow starts, on each system", async () => {
    const everySpec = globSync("noldova.teamrun.window/tests/**/*.spec.ts", { cwd: source }).map(t => t.replaceAll(path.sep, "/")).sort();
    const workflow = readFileSync(path.join(repository, ".github", "workflows", "build-and-test.yml"), "utf8");
    const targets = [...workflow.matchAll(/\{"target":"(?<target>[^"]+)","parts":"\[(?<parts>[\d,]+)\]"\}/gu)];

    for (const { groups } of targets) {
      const target = groups?.["target"] ?? "";
      const parts = (groups?.["parts"] ?? "").split(",");
      assert.deepEqual(parts, parts.map((_, i) => String(i + 1)), target);
      if (parts.length === 1)
        continue;
      const files: string[] = [];
      for (const number of parts) {
        const part = SpecPart.parse(`${number}/${parts.length}`);
        assert.ok(!Object.isNull(part));
        files.push(...(await new AngularSpecs(source).selectAsync(everySpec, part)).files);
      }
      assert.deepEqual(files.sort(), everySpec, target);
    }

    assert.ok(everySpec.length > 0);
    assert.deepEqual(targets.map(t => t.groups?.["target"]),
      ["Linux arm64", "Windows x64", "Windows arm64", "macOS x64", "macOS arm64", "Windows x64", "macOS arm64"]);
  });

  it("has times only for spec files this repository holds", () => {
    const times = JsonFields.record(JSON.parse(readFileSync(path.join(source, AngularSpecs.TIMES_FILE), "utf8")));

    assert.ok(Object.keys(times).length > 0);
    assert.deepEqual(Object.keys(times).filter(t => !existsSync(path.join(source, t))), []);
  });
});
