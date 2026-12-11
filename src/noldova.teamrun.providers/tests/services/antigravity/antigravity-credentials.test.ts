/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

@TestClass
export class AntigravityCredentialsTests {
  private static readonly sharedSources: readonly string[] = ["usual-folder", "failure-describer", "home-instructions", "person-instructions"];
  private static readonly credentialPattern: RegExp =
    /acp_token|oauth_creds|credential|keychain|keytar|keyring|generic-password|secret-tool|CredRead|libsecret/iu;

  @TestMethod
  public readsNoneOfAntigravitysCredentialsSinceNeitherItsSourceNorTheSharedCodeItRunsThroughNamesATokenFileKeychainOrCredentialStore(): void {
    const root = AntigravityCredentialsTests.packageRoot(dirname(fileURLToPath(import.meta.url)));
    const services = join(root, "src", "services");
    const files = [...["antigravity", "acp", "installs", "process"].flatMap(t => AntigravityCredentialsTests.sourcesIn(join(services, t))),
      ...AntigravityCredentialsTests.sourcesIn(join(root, "src", "models")).filter(t => t.includes("antigravity")),
      ...AntigravityCredentialsTests.sourcesIn(services).filter(t => AntigravityCredentialsTests.sharedSources.includes(basename(t).replace(/\.[jt]s$/u, "")))];

    Assert.isTrue(files.length >= 30, files.join(","));
    Assert.areEqual(AntigravityCredentialsTests.sharedSources.length,
      files.filter(t => AntigravityCredentialsTests.sharedSources.includes(basename(t).replace(/\.[jt]s$/u, ""))).length, files.join(","));
    Assert.areEqual(String.empty, files.filter(t => AntigravityCredentialsTests.credentialPattern.test(readFileSync(t, "utf8"))).join(","));
  }

  @TestMethod
  public findsACredentialNameWhereverASourceWouldReadOne(): void {
    Assert.areEqual("true,true,true,true,false", ["readFileSync(join(home, \"antigravity-acp\", \"acp_token.json\"))",
      "execFile(\"security\", [\"find-generic-password\"])",
      "import keytar from \"keytar\";", "new Keyring(\"antigravity\")", "readFileSync(join(this.directory, Resources.antigravityModelsFile))"]
      .map(t => String(AntigravityCredentialsTests.credentialPattern.test(t))).join(","));
  }

  private static packageRoot(start: string): string {
    let folder = start;
    while (!existsSync(join(folder, "src", "services", "antigravity"))) {
      const parent = dirname(folder);
      if (parent === folder)
        throw new Error(`No package folder above ${start}.`);
      folder = parent;
    }
    return folder;
  }

  private static sourcesIn(folder: string): string[] {
    return readdirSync(folder).filter(t => /\.[jt]s$/u.test(t) && !t.endsWith(".d.ts")).map(t => join(folder, t));
  }
}
