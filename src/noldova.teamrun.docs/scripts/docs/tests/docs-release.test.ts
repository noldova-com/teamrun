/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

import "@noldova/context.core";

import { ChangeEntry } from "../../../../../scripts/packages/change-entry.ts";
import { VersionSetter } from "../../../../../scripts/packages/version-setter.ts";
import { DocsPageGenerator } from "../docs-page-generator.ts";

const REPOSITORY: string = path.resolve(import.meta.dirname, "../../../../..");
const CHANGELOG: string = "# Changelog\n\n## Unreleased\n\n## 0.0.10\n\n- **An older fix:** it worked.\n";
const ENTRY: string = "### Fixed\n\n- **A fix:** it works (#335).\n";

class DocsReleaseFixture {
  private static readonly RELEASE_FILE: string = path.join(DocsPageGenerator.GENERATED_FOLDER, "release.ts");

  public readonly root: string;

  private constructor(root: string) {
    this.root = root;
  }

  public static async createAsync(changelog: string): Promise<DocsReleaseFixture> {
    const root = await mkdtemp(path.join(tmpdir(), "docs-release-"));
    await writeFile(path.join(root, "CHANGELOG.md"), changelog);
    return new DocsReleaseFixture(root);
  }

  public async releasedVersionAsync(): Promise<string> {
    await new DocsPageGenerator(this.root).writeReleaseAsync();
    const module = await readFile(path.join(this.root, DocsReleaseFixture.RELEASE_FILE), "utf8");
    const found = /export const releasedVersion = "(.+)";/u.exec(module);
    assert.ok(!Object.isNull(found), `release.ts names no version:\n${module}`);
    const version = found[1];
    assert.ok(Object.isString(version), `release.ts names no version:\n${module}`);
    return version;
  }

  public async removeAsync(): Promise<void> {
    await rm(this.root, { recursive: true, force: true });
  }
}

class DeployWorkflow {
  private static readonly FILE: string = path.join(REPOSITORY, ".github/workflows/deploy.yml");

  public static async jobAsync(name: string): Promise<string> {
    const text = await readFile(DeployWorkflow.FILE, "utf8");
    const start = text.indexOf(`\n  ${name}:\n`);
    assert.notEqual(start, -1, `deploy.yml has no ${name} job.`);
    const next = /\n {2}[a-z-]+:\n/gu;
    next.lastIndex = start + 1;
    const end = next.exec(text);
    return text.slice(start, Object.isNull(end) ? text.length : end.index);
  }
}

class ReleaseDeployWorkflow {
  private static readonly FILE: string = path.join(REPOSITORY, ".github/workflows/deploy-release.yml");

  public static async textAsync(): Promise<string> {
    return await readFile(ReleaseDeployWorkflow.FILE, "utf8");
  }
}

describe("The docs a release deploys", () => {
  const fixtures: DocsReleaseFixture[] = [];

  afterEach(async () => {
    for (const fixture of fixtures.splice(0))
      await fixture.removeAsync();
  });

  it("show the version before the release while its entries wait under changes/, and the release's once set-version moves them in", async () => {
    const unreleased = await DocsReleaseFixture.createAsync(CHANGELOG);
    const released = await DocsReleaseFixture.createAsync(VersionSetter.release(CHANGELOG, "0.0.11", [ChangeEntry.parse("changes/335.md", ENTRY)]));
    fixtures.push(unreleased, released);

    assert.deepEqual([await unreleased.releasedVersionAsync(), await released.releasedVersionAsync()], ["0.0.10", "0.0.11"]);
  });

  it("are built once, by the release's staging deploy, at its commit with the tag's version, and production takes it once staging approved it", async () => {
    const find = await DeployWorkflow.jobAsync("find");
    const docs = await DeployWorkflow.jobAsync("docs");

    assert.match(find, /echo "version=\$\{TAG#teamrun-\}" >> "\$GITHUB_OUTPUT"/u);
    assert.match(docs, new RegExp(["build: >-", "npm-retry ci --no-audit --no-fund",
      "&& \\{ \\[ \"\\$\\(node -p 'require\\(\"\\./version\\.json\"\\)\\.version'\\)\" = '\\$\\{\\{ needs\\.find\\.outputs\\.version \\}\\}' \\]",
      "\\|\\| npm run set-version -- \\$\\{\\{ needs\\.find\\.outputs\\.version \\}\\}; \\}", "&& npm run build:docs\\n"].join("\\n\\s+"), "u"));
    assert.match(docs, /ref: \$\{\{ needs\.find\.outputs\.commit \}\}\n/u);
    assert.match(docs, /tag: \$\{\{ inputs\.tag \}\}\n/u);
    assert.match(docs, /if: needs\.find\.outputs\.digest == '' && inputs\.environment == 'staging'\n/u);
    const approved = await DeployWorkflow.jobAsync("approved");
    assert.match(find, /if \[ "\$ENVIRONMENT" != staging \]; then\n\s+wanted="\$TAG-approved"\n/u);
    assert.match(find, /if \[ "\$ENVIRONMENT" != staging \]; then\n\s+echo "::error::.+"\n\s+exit 1\n/u);
    assert.match(approved, /needs\.move\.result == 'success'/u);
    assert.match(approved, /inputs\.environment == 'staging'/u);
    assert.match(approved, /label: \$\{\{ inputs\.tag \}\}-approved\n/u);
  });

  it("reach production once staging has, after the release's dispatch or when started by hand with its tag", async () => {
    const release = (await ReleaseDeployWorkflow.textAsync()).replaceAll("\r\n", "\n");
    const tag = "      tag: ${{ github.event_name == 'workflow_dispatch' && inputs.tag || github.event.client_payload.tag }}\n";

    assert.match(release, /\n {2}repository_dispatch:\n {4}types: \[teamrun-released\]\n {2}workflow_dispatch:\n {4}inputs:\n {6}tag:\n/u);
    assert.match(release, /\n {2}production:\n(?: {4}.*\n)*? {4}needs: staging\n/u);
    assert.match(release, /\n {2}production:\n(?: {4}.*\n)*? {6}environment: production\n/u);
    assert.equal(release.split(tag).length - 1, 2);
  });
});
