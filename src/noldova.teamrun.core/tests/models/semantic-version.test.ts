/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SemanticVersion } from "@noldova/teamrun.core";

@TestClass
export class SemanticVersionTests {
  @TestMethod
  public readsTheReleaseAndPreReleaseWithoutTheBuild(): void {
    const read = ["1.19.6", "2.1.211-beta.1", "3.0.0-rc-1+build.7", "4.0.0+exp-sha"]
      .map(t => SemanticVersion.parse(t))
      .map(t => `${t.major} ${t.release} ${t.preRelease}`);

    Assert.areEqual("1 1.19.6 null|2 2.1.211 beta.1|3 3.0.0 rc-1|4 4.0.0 null", read.join("|"));
  }

  @TestMethod
  public ordersVersionsBySemanticPrecedence(): void {
    const ordered = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0", "1.0.1", "1.2",
      "1.10.0"].map(t => SemanticVersion.parse(t));
    const signs: string[] = [];

    for (const [index, version] of ordered.entries())
      for (const other of ordered.slice(index + 1))
        signs.push(`${version.compareTo(other)}${other.compareTo(version)}`);

    Assert.areEqual(55, signs.length);
    Assert.isTrue(signs.every(t => t === "-11"));
    Assert.areEqual(0, SemanticVersion.parse("1.2").compareTo(SemanticVersion.parse("1.2.0")));
    Assert.areEqual(0, SemanticVersion.parse("1.0.0+a").compareTo(SemanticVersion.parse("1.0.0+b")));
  }
}
