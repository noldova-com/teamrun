/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

@TestClass
export class LongTextsTests {
  @TestMethod
  public readsUnbrokenRunsOfFourAndAHalfMillionCharactersInAProcessWhoseEngineNoLongerOptimizesPatterns(): void {
    const script = `import { ContentClip, DetailKind, MentionToken, Message, MessageAuthor, MessageDetail, MessageStatus, Resources, WrittenImageReader } from "@noldova/teamrun.protocol";
      const long = "a".repeat(4_500_000);
      const clip = new ContentClip(ContentClip.pathOf([long, 1]), 0);
      const drawn = new Message("m", "c", 0, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, \`![a](out/a.png)\\n\\n![b](data:image/png;base64,\${long})\`, null, "t")], null, "t", null, "t");
      process.stdout.write([clip.segments()[0].length, MentionToken.at(\`[@\${long}](mention:x)\`, 0), MentionToken.at(\`[@x](mention:\${long})\`, 0),
        \`rm\${" ".repeat(4_500_000)}/work/app/out.png\`.split(Resources.pathBreakPattern).filter(t => t.length > 0),
        new WrittenImageReader().markdownImageSourcesOf(drawn)].join("|"));`;

    const run = spawnSync(process.execPath, ["--no-regexp-optimization", "--input-type=module", "--eval", script],
      { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" });

    Assert.areEqual("4500000|||rm,/work/app/out.png|out/a.png", run.stdout, run.stderr);
  }
}
