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
  public readsUnbrokenRunsOfFourteenMillionCharactersInAProcessWhoseEngineNoLongerOptimizesPatterns(): void {
    const script = `import { ContentClip, DetailKind, MentionToken, Message, MessageAuthor, MessageDetail, MessageStatus, WrittenImageReader } from "@noldova/teamrun.protocol";
      const long = "a".repeat(14_000_000);
      const clip = new ContentClip(ContentClip.pathOf([long, 1]), 0);
      const step = new MessageDetail(0, DetailKind.Command, \`\${" ".repeat(14_000_000)}/work/app/out.png\`, null, "t");
      const message = new Message("m", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [step], null, "t", null, "t");
      const drawn = new Message("m", "c", 0, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, \`![a](out/a.png)\\n\\n![b](data:image/png;base64,\${long})\`, null, "t")], null, "t", null, "t");
      process.stdout.write([clip.segments()[0].length, MentionToken.at(\`[@\${long}](mention:x)\`, 0), MentionToken.at(\`[@x](mention:\${long})\`, 0),
        new WrittenImageReader().namedPathsOf(message, "/work/app"),
        new WrittenImageReader().markdownImageSourcesOf(drawn)].join("|"));`;

    const run = spawnSync(process.execPath, ["--no-regexp-optimization", "--input-type=module", "--eval", script],
      { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" });

    Assert.areEqual("14000000|||/work/app/out.png|out/a.png", run.stdout, run.stderr);
  }
}
