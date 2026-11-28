/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { DocumentCheck } from "../document-check.ts";
import { CheckRepository } from "./fixtures/check-repository.fixture.ts";

const ATTRIBUTES = "* text=auto eol=lf\n";
const PAGE = "src/noldova.teamrun.docs/src/pages/git.md";
const SHOT = "src/noldova.teamrun.docs/public/screenshots/git-chip.png";

const repositories: CheckRepository[] = [];

const runAsync = async (sources: Readonly<Record<string, string>>): Promise<{ passed: boolean; lines: readonly string[] }> => {
  const repository = await CheckRepository.createAsync({ ".gitattributes": ATTRIBUTES, ...sources });
  repositories.push(repository);
  return await repository.runAsync(new DocumentCheck(repository.root, repository.files));
};

describe("DocumentCheck", () => {
  afterEach(async () => {
    await Promise.all(repositories.splice(0).map(async t => await t.removeAsync()));
  });

  it("finds a docs page's screenshot, linked from the site's root, in the docs site's public folder", async () => {
    const { passed, lines } = await runAsync({ [PAGE]: "# Git\n\n![A chip](/screenshots/git-chip.png)\n", [SHOT]: "png\n" });

    assert.deepEqual(lines, ["Checked 3 files and the links of 1 Markdown documents."]);
    assert.equal(passed, true);
  });

  it("refuses a docs page's link to a screenshot the docs site's public folder lacks, at its line", async () => {
    const { passed, lines } = await runAsync({ [PAGE]: "# Git\n\n![A chip](/screenshots/gone.png)\n", [SHOT]: "png\n" });

    assert.deepEqual(lines, [
      `${PAGE}:3: the link "/screenshots/gone.png" points to a missing file.`,
      "Checked 3 files and the links of 1 Markdown documents."
    ]);
    assert.equal(passed, false);
  });

  it("resolves a root link outside the docs pages from the repository's root, never the docs site's public folder", async () => {
    const { passed, lines } = await runAsync({ "README.md": "# TeamRun\n\n![A chip](/screenshots/git-chip.png)\nSee [the screenshot](/src/noldova.teamrun.docs/public/screenshots/git-chip.png).\n", [SHOT]: "png\n" });

    assert.deepEqual(lines, [
      "README.md:3: the link \"/screenshots/git-chip.png\" points to a missing file.",
      "Checked 3 files and the links of 1 Markdown documents."
    ]);
    assert.equal(passed, false);
  });
});
