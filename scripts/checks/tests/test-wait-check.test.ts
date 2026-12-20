/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { TestWaitCheck } from "../test-wait-check.ts";
import { CheckRepository } from "./fixtures/check-repository.fixture.ts";
import type { CheckRun } from "./fixtures/check-run.fixture.ts";

const FILE = "src/noldova.teamrun.runtime/tests/fixtures/sample-clock.fixture.ts";
const CALL = "setTimeout(resolve, milliseconds)";
const TIMER = "export const wait = (milliseconds: number): Promise<void> => new Promise(resolve => {\n" +
  "  const timer = setTimeout(resolve, milliseconds);\n});\n";
const SECOND = "export const pause = (done: () => void): void => {\n  setTimeout(done, 10);\n};\n";
const CHECKED = "Checked 3 test files for fixed pauses, and the Window specs for vi.waitFor";
const OUTSIDE = `${FILE}:5: pauses for a fixed time outside \`${CALL}\`, the one pause README.md, Fixed pauses, lists for this file`;

const repositories: CheckRepository[] = [];

class PauseRepository {
  public static async runAsync(row: string, text: string): Promise<CheckRun> {
    const readme = `### Fixed pauses\n\n| Test file | Why it pauses |\n|---|---|\n${row}\n`;
    const repository = await CheckRepository.createAsync({
      "README.md": readme,
      [FILE]: text,
      "src/noldova.teamrun.window/tests/fixtures/wait.fixture.ts": "export const ready = true;\n",
      "src/noldova.teamrun.window/tests/app/sample.spec.ts": "export const ready = true;\n"
    });
    repositories.push(repository);
    return await repository.runAsync(new TestWaitCheck(repository.root, repository.files));
  }
}

describe("TestWaitCheck", () => {
  afterEach(async () => {
    await Promise.all(repositories.splice(0).map(async t => await t.removeAsync()));
  });

  it("lets a file listed with one call pause on that call", async () => {
    const { passed, lines } = await PauseRepository.runAsync(`| \`${FILE}\`, only \`${CALL}\` | The deadline. |`, TIMER);

    assert.deepEqual(lines, [CHECKED]);
    assert.equal(passed, true);
  });

  it("refuses a second pause in a file listed with one call, at its line only", async () => {
    const { passed, lines } = await PauseRepository.runAsync(`| \`${FILE}\`, only \`${CALL}\` | The deadline. |`, TIMER + SECOND);

    assert.deepEqual(lines, [OUTSIDE, CHECKED]);
    assert.equal(passed, false);
  });

  it("refuses a file listed with one call that no longer makes it, and its other pause", async () => {
    const { passed, lines } = await PauseRepository.runAsync(`| \`${FILE}\`, only \`${CALL}\` | The deadline. |`, `export const ready = true;\n\n\n${SECOND}`);

    assert.deepEqual(lines, [OUTSIDE, `README.md:5: lists ${FILE}, which no longer pauses for a fixed time with \`${CALL}\``, CHECKED]);
    assert.equal(passed, false);
  });

  it("still lets a file listed without a call pause anywhere", async () => {
    const { passed, lines } = await PauseRepository.runAsync(`| \`${FILE}\` | It pauses. |`, TIMER + SECOND);

    assert.deepEqual(lines, [CHECKED]);
    assert.equal(passed, true);
  });

  it("refuses every pause in a file the table doesn't list", async () => {
    const { passed, lines } = await PauseRepository.runAsync("| `src/other.test.ts` | It pauses. |", TIMER + SECOND);

    assert.deepEqual(lines.slice(0, 2), [`${FILE}:2: pauses for a fixed time`, `${FILE}:5: pauses for a fixed time`]);
    assert.equal(passed, false);
  });
});
