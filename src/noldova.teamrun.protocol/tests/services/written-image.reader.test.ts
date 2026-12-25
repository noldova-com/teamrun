/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, Resources, WrittenImageReader } from "@noldova/teamrun.protocol";

@TestClass
export class WrittenImageReaderTests {
  @TestMethod
  public findsTheImagesAReplysChangesAddOrUpdateInItsProject(): void {
    const paths = new WrittenImageReader().pathsOf(WrittenImageReaderTests.message([
      ["change", { changes: [{ path: "D:\\work\\app\\chart.png", kind: "add" }, { path: "D:\\work\\app\\notes.md", kind: "add" },
        { path: "D:\\work\\app\\old.gif", kind: "delete" }, { path: "D:\\work\\other\\logo.webp", kind: "add" }, { path: "D:\\work\\app\\icon.svg", kind: "update" }] }],
      ["edit", { tool: "Write", input: { file_path: "D:/work/app/docs/shot.JPG", content: "x" } }]
    ]), "D:\\work\\app\\");

    Assert.areEqual("D:\\work\\app\\chart.png,D:\\work\\app\\icon.svg,D:/work/app/docs/shot.JPG", paths.join(","));
  }

  @TestMethod
  public countsNoImageAReplyOnlyNamesAsWrittenAndListsTheOnesItNamesOnceWhenItsEvidenceIsPartial(): void {
    const message = WrittenImageReaderTests.message([
      ["Saved the chart to D:\\work\\app\\out\\chart.png, and a copy at `d:/work/app/out/CHART.png`.", null],
      ["ran", { command: "python plot.py", output: ["wrote /tmp/plot.png", { file: "D:\\work\\app\\out\\plot.webp" }, "drew /work/app/logo.SVG"] }],
      ["no images", { text: "D:\\work\\app\\readme.md and D:\\work\\app.png" }],
      ["drew", { text: "D:\\work\\app\\diagram.svg" }]
    ]);
    const reader = new WrittenImageReader();

    Assert.areEqual("||D:\\work\\app\\out\\chart.png,D:\\work\\app\\out\\plot.webp,D:\\work\\app\\diagram.svg", [reader.pathsOf(message, "D:/work/app").join(","),
      reader.unconfirmedPathsOf(message, "D:/work/app").join(","), reader.unconfirmedPathsOf(WrittenImageReaderTests.partial(message), "D:/work/app").join(",")].join("|"));
  }

  @TestMethod
  public leavesOutGeneratedImagesAndTheirBytes(): void {
    const paths = WrittenImageReaderTests.named([
      ["Generated image", { itemType: "imageGeneration", savedPath: "D:\\work\\app\\gen.png", imageData: "D:\\work\\app\\hidden.png" }],
      ["Generated image", { itemType: "imageGeneration", savedPath: null }],
      ["Wrote D:\\work\\app\\gen.png and D:\\work\\app\\kept.gif", null]
    ], "D:\\work\\app");

    Assert.areEqual("D:\\work\\app\\kept.gif", paths.join(","));
  }

  @TestMethod
  public findsWhereAGeneratedImageWasSavedInItsProject(): void {
    const reader = new WrittenImageReader();
    const details = WrittenImageReaderTests.message([
      ["Generated image", { itemType: "imageGeneration", savedPath: "d:/WORK/app/out/gen.PNG", imageData: "AAAA" }],
      ["Generated image", { itemType: "imageGeneration", savedPath: "D:\\work\\other\\gen.png" }],
      ["Generated image", { itemType: "imageGeneration", savedPath: "D:\\work\\app\\..\\other\\gen.png" }],
      ["Generated image", { itemType: "imageGeneration", savedPath: "D:\\work\\app\\gen.txt" }],
      ["Generated image", { itemType: "imageGeneration", savedPath: null }],
      ["Wrote", { savedPath: "D:\\work\\app\\gen.png" }],
      ["listed", ["D:\\work\\app\\gen.png"]]
    ]).details;

    Assert.areEqual("d:/WORK/app/out/gen.PNG,,,,,,", details.map(t => reader.generatedPathOf(t, "D:\\work\\app\\") ?? String.empty).join(","));
  }

  @TestMethod
  public findsTheCopyTeamRunStoredOfAGeneratedImage(): void {
    const reader = new WrittenImageReader();
    const details = WrittenImageReaderTests.message([
      ["Generated image", { itemType: "imageGeneration", savedPath: "C:\\Users\\me\\gen.png", storedPath: "C:\\data\\images\\m-0.png", imageData: null }],
      ["Generated image", { itemType: "imageGeneration", storedPath: "C:\\data\\images\\m-1.bin" }],
      ["Generated image", { itemType: "imageGeneration", storedPath: null }],
      ["Wrote", { storedPath: "C:\\data\\images\\m-3.png" }]
    ]).details;

    Assert.areEqual("C:\\data\\images\\m-0.png,,,", details.map(t => reader.storedPathOf(t) ?? String.empty).join(","));
  }

  @TestMethod
  public leavesOutStoredCopiesAndPathsThatClimbOutOfTheProject(): void {
    const paths = WrittenImageReaderTests.named([
      ["Generated image", { itemType: "imageGeneration", savedPath: null, storedPath: "D:\\work\\app\\.data\\images\\m-0.png" }],
      ["Wrote D:\\work\\app\\.data\\images\\m-0.png, D:\\work\\app\\..\\secret.png and D:\\work\\app\\out\\kept.png", null]
    ], "D:\\work\\app");

    Assert.areEqual("D:\\work\\app\\out\\kept.png", paths.join(","));
  }

  @TestMethod
  public findsTheImagePathBesideAnImagesBytesScanningEachPieceOnlyUpToItsLastExtension(): void {
    const bytes = Buffer.from(Array.from({ length: 1_300_000 }, (_, i) => (i * 7919 + (i >> 8)) % 256)).toString("base64");
    const message = WrittenImageReaderTests.message([
      ["Generated autumn.jpg", { tool: "other", content: [{ type: "image", data: bytes, mimeType: "image/jpeg" }] }],
      ["Copied it", { rawOutput: `${bytes.slice(0, 200_000)} copied to D:\\work\\app\\images\\autumn.jpg ${bytes.slice(0, 200_000)}.png` }]
    ]);
    const search = Resources.writtenImagePathSearch;
    const counting = new RegExp(search.source, search.flags);
    let scanned = 0;
    Object.defineProperty(counting, Symbol.matchAll, {
      value: (text: string) => {
        scanned += text.length;
        return search[Symbol.matchAll](text);
      }
    });
    Object.defineProperty(Resources, "writtenImagePathSearch", { value: counting });
    let paths: readonly string[];
    try {
      paths = new WrittenImageReader().unconfirmedPathsOf(WrittenImageReaderTests.partial(message), "D:/work/app");
    }
    finally {
      Object.defineProperty(Resources, "writtenImagePathSearch", { value: search });
    }

    Assert.areEqual("autumn.jpg".length + "D:\\work\\app\\images\\autumn.jpg".length + 200_000 + ".png".length, scanned);
    Assert.areEqual("D:\\work\\app\\images\\autumn.jpg", paths.join(","));
  }

  @TestMethod
  public findsWhatOnePlainSearchOfTheWholeTextFindsInEveryShortTextAndManyLongerOnes(): void {
    const tokens = ["C:\\", "/", "x:/", " ", "\n", "\"", "<", "|", "*", "`", ".png", ".jpeg", ".pngx", ".GIF", "a", "+", ".."];
    const texts = [[String.empty]];
    for (let length = 1; length <= 3; length++)
      texts.push(texts.at(-1)!.flatMap(t => tokens.map(u => `${t}${u}`)));
    let seed = 314;
    const next = (count: number): number => (seed = seed * 48_271 % 2_147_483_647) % count;
    const longer = Array.from({ length: 1_000 }, () => Array.from({ length: 4 + next(9) }, () => tokens[next(tokens.length)]).join(String.empty));
    const reference = (text: string, root: string): string[] => {
      const found = new Map<string, string>();
      for (const [path] of text.matchAll(Resources.writtenImagePathSearch)) {
        const slashed = path.replaceAll("\\", "/");
        const key = root === "/" ? slashed : slashed.toLowerCase();
        if (key.startsWith(root) && !key.split("/").includes("..") && !found.has(key))
          found.set(key, path);
      }
      return [...found.values()];
    };

    for (const text of [...texts.flat(), ...longer])
      for (const root of ["C:/", "/"])
        Assert.areEqual(`${text} → ${reference(text, root.toLowerCase()).join(",")}`,
          `${text} → ${WrittenImageReaderTests.named([[text, null]], root).join(",")}`);
  }

  @TestMethod
  public findsTheImageFileAMarkdownImagesAddressNamesInsideTheProject(): void {
    const reader = new WrittenImageReader();
    const found = (root: string, ...sources: readonly string[]): string => sources.map(t => reader.markdownImagePathOf(t, root) ?? "null").join(",");

    Assert.areEqual("/work/app/out/chart.png,/work/app/out/my chart.png,/work/app/a.SVG,/work/app/out/./b.gif",
      found("/work/app/", " ./out/chart.png ", "out/my%20chart.png", "/work/app/a.SVG", "././out/./b.gif"));
    Assert.areEqual("D:\\work\\app\\out\\shot.jpg,D:/WORK/app/x.webp,D:\\work\\app\\50%.png",
      found("D:\\work\\app", "out\\shot.jpg", "D:/WORK/app/x.webp", "50%.png"));
  }

  @TestMethod
  public findsNoFileForAnAddressWithASchemeOrOutsideTheProjectOrNotAnImage(): void {
    const reader = new WrittenImageReader();
    const refused = ["http://example.com/a.png", "https://example.com/a.png", "HTTPS://example.com/a.png", "data:image/png;base64,AAAA.png",
      "javascript:alert(1)//.png", "file:///work/app/a.png", "//server/share/a.png", "\\\\server\\share\\a.png", "D:a.png", "C:/work/app/a.png",
      "../other/a.png", "out/../../a.png", "out\\..\\..\\a.png", "%2E%2E/a.png", "..%2Fa.png", "out%2F..%2F..%2Fa.png", "/work/other/a.png",
      "notes.md", "a.png?size=2", "a%0A.png", "a\u0000.png", "", "  "];

    Assert.areEqual(refused.map(() => "null").join(","), refused.map(t => reader.markdownImagePathOf(t, t.startsWith("C:") || t.startsWith("D:") ? "D:\\work\\app" : "/work/app") ?? "null").join(","));
  }

  @TestMethod
  public findsTheImageFileAFullAddressNamesInAnyOfTheChatsFoldersAndJoinsARelativeOneToTheProjectAlone(): void {
    const reader = new WrittenImageReader();
    const others = ["/work/clone", "/data/scratch/c1"];
    const message = WrittenImageReaderTests.message([
      ["![a](out/a.png) ![b](/work/clone/b.png) ![c](</data/scratch/c1/my chart.png>) ![again](/work/clone/b.png) ![other](/data/scratch/c2/d.png)", null]
    ]);

    Assert.areEqual("/work/app/out/a.png,/work/clone/b.png,/data/scratch/c1/my chart.png", reader.markdownImagePathsIn(message, "/work/app", others).join(","));
    Assert.areEqual("/data/scratch/c1/my chart.png", reader.markdownImagePathIn("/data/scratch/c1/my%20chart.png", "/work/app", others));
    Assert.areEqual("D:/clone/x.png", reader.markdownImagePathIn("D:/clone/x.png", "D:\\work\\app", ["D:\\Clone"]));
    for (const refused of ["/data/scratch/c1/../c2/d.png", "/data/scratch/c10/d.png", "/work/clone/notes.md", "https://example.com/a.png"])
      Assert.isNull(reader.markdownImagePathIn(refused, "/work/app", others));
  }

  @TestMethod
  public followsTheParentSegmentsOfAnAddressThatLeadsIntoOneOfTheChatsFoldersAndRefusesOneThatLeadsElsewhere(): void {
    const reader = new WrittenImageReader();
    const found = (root: string, others: readonly string[], ...sources: readonly string[]): string =>
      sources.map(t => reader.markdownImagePathIn(t, root, others) ?? "null").join(",");

    Assert.areEqual("/work/clone/b.png,/work/app/a.png,/work/clone/my chart.png,/work/app/c.png",
      found("/work/app/", ["/work/clone"], "../clone/b.png", "out/../a.png", "/work/app/../clone/my%20chart.png", "/work/clone/../app/./c.png"));
    Assert.areEqual("D:\\Work\\clone\\x.png,D:\\Work\\app\\y.png",
      found("D:\\Work\\app", ["D:\\work\\clone"], "..\\clone\\x.png", "D:/Work/clone/../app/y.png"));
    Assert.areEqual("/work/app/chart.png,/work/clone/b.png,/work/app/c.png", found("/work/app", ["/work/clone"],
      "out//../chart.png", "..//clone///x//../b.png", "/..//work/app/c.png"));
    Assert.areEqual("D:/app/x.png,//server/share/clone/y.png", `${found("D:/app", [], "D://app/out//../x.png")},${found("//server/share/app",
      ["//server/share/clone"], "../clone//y.png")}`);
    Assert.areEqual("null,/work/app/out//../../x.png", ["out//../a.png", "out//../../x.png"]
      .map(t => reader.outsideMarkdownImagePathOf(t, "/work/app", []) ?? "null").join(","));
    Assert.areEqual("null,null,null,null,null,null", found("/work/app", ["/work/clone"],
      "../x/b.png", "../../clone/b.png", "../clone/notes.md", "../clone/a%0A.png", "//server/../work/app/a.png", "https://example.com/../a.png"));
  }

  @TestMethod
  public findsTheImageFileAnAddressNamesOutsideEveryOneOfTheChatsFolders(): void {
    const reader = new WrittenImageReader();
    const others = ["/work/clone", "/data/scratch/c1"];
    const found = (root: string, ...sources: readonly string[]): string =>
      sources.map(t => reader.outsideMarkdownImagePathOf(t, root, others) ?? "null").join(",");

    Assert.areEqual("/tmp/my chart.png,/work/app/../x.png,/work/app/out/../../x.png,/data/scratch/c1/../c2/d.png,"
      + "/data/scratch/c10/d.png,//server/share/a.png,/../../a.png",
      found("/work/app/", "/tmp/my%20chart.png", "../x.png", "out/../../x.png", "/data/scratch/c1/../c2/d.png",
        "/data/scratch/c10/d.png", "//server/share/a.png", "/../../a.png"));
    Assert.areEqual("C:\\temp\\a.png,\\\\server\\share\\a.png,null",
      found("D:\\work\\app", "C:\\temp\\a.png", "\\\\server\\share\\a.png", "D:/WORK/app/a.png"));
    Assert.areEqual("null,null,null,null,null,null,null,null,null,null", found("/work/app", "out/a.png", "out/../a.png", "./out/./a.png", "../clone/b.png",
      "/data/scratch/c1/d.png", "https://example.com/a.png", "data:image/png;base64,AAAA.png", "/tmp/notes.md", "/tmp/a%0A.png", ""));
  }

  @TestMethod
  public listsTheImagesAReplysMarkdownDrawsOnceAndLeavesThemOutOfItsWrittenImages(): void {
    const reader = new WrittenImageReader();
    const message = WrittenImageReaderTests.message([
      ["Here is ![the chart](./out/chart.png \"Chart\"), ![b](<out/my chart.png>), ![c](out/chart\\_2.png), ![web](https://example.com/a.png), ![again](./out/chart.png) and ![case](OUT/CHART.png).", null],
      ["Saved /work/app/kept.gif and drew ![shot](/work/app/shot.jpg) and ![up](../up.png).\n\n[ref]: out/ref.webp \"Ref\"\n  [far]:\n  <out/far away.svg>", null],
      ["![](out/ignored.txt)", { text: "![payload](out/payload.png)" }],
      ["As code: `![span](/work/app/span.png)`, ``![double `tick`](out/double.png)``, and\n```md\n![fenced](out/fenced.png)\n````\n"
        + "~~~\n![unclosed](out/unclosed.png)", null]
    ]);

    Assert.areEqual("/work/app/out/chart.png,/work/app/out/my chart.png,/work/app/out/chart_2.png,/work/app/OUT/CHART.png,/work/app/shot.jpg,/work/app/out/ref.webp,"
      + "/work/app/out/far away.svg",
      reader.markdownImagePathsOf(message, "/work/app").join(","));
    Assert.areEqual("/work/app/kept.gif,/work/app/span.png", reader.unconfirmedPathsOf(WrittenImageReaderTests.partial(message), "/work/app").join(","));
  }

  @TestMethod
  public leavesAnImageAReplysMarkdownDrawsThroughParentSegmentsOutOfItsWrittenImages(): void {
    const message = WrittenImageReaderTests.message([["Saved /work/app/a.png and /work/app/b.png and drew ![chart](out/../a.png).", null]]);

    Assert.areEqual("/work/app/b.png", new WrittenImageReader().unconfirmedPathsOf(WrittenImageReaderTests.partial(message), "/work/app").join(","));
  }

  @TestMethod
  public listsTheAddressesAReplysMarkdownDrawsImagesFromWhateverTheyNameOnceEach(): void {
    const message = WrittenImageReaderTests.message([
      ["![a](out/a%20b.png) ![web]( https://example.com/a.png ) ![data](data:image/png;base64,AAAA) ![again](out/a%20b.png) ![c](out/c\\_d.png)", null],
      ["`![span](span.png)`\n\n[ref]: data:image/gif;base64,R0lG", null]
    ]);

    Assert.areEqual("out/a%20b.png|https://example.com/a.png|data:image/png;base64,AAAA|out/c_d.png|data:image/gif;base64,R0lG",
      new WrittenImageReader().markdownImageSourcesOf(message).join("|"));
  }

  @TestMethod
  public readsATextsWholeWordsWithinAMillionCharacters(): void {
    const ends = ["\n", " "].map(t => WrittenImageReaderTests.drawn(`![a](out/a.png)${t}![b](out/${"b".repeat(1_000_000)}.png) ![c](out/c.png)`));
    const filled = "x".repeat(1_000_000 - "![a](out/a.png) ".length);

    Assert.areEqual("/work/app/out/a.png|/work/app/out/a.png", ends.join("|"));
    Assert.areEqual("/work/app/out/a.png", WrittenImageReaderTests.drawn(`${filled} ![a](out/a.png)`));
    Assert.areEqual("", WrittenImageReaderTests.drawn(`${filled} ![a](out/a.png)x`));
    Assert.areEqual("", WrittenImageReaderTests.drawn(`![b](out/${"b".repeat(1_000_000)}.png)`));
  }

  @TestMethod
  public endsACodeSpanAtABlankLine(): void {
    Assert.areEqual("/work/app/out/chart.png", WrittenImageReaderTests.drawn("Use the ` key.\n\n![chart](out/chart.png)\n\nThen press ` again."));
    Assert.areEqual("/work/app/out/chart.png", WrittenImageReaderTests.drawn("Use the ` key.\r\n \r\n![chart](out/chart.png)\r\n\r\nThen press ` again."));
  }

  @TestMethod
  public skipsIndentedCodeButNotALineThatContinuesAParagraph(): void {
    Assert.areEqual("/work/app/out/after.png", WrittenImageReaderTests.drawn("Text.\n\n    ![code](out/code.png)\n\tmore ![tab](out/tab.png)\n\n![after](out/after.png)"));
    Assert.areEqual("/work/app/out/kept.png", WrittenImageReaderTests.drawn("Paragraph\n    ![kept](out/kept.png)"));
  }

  @TestMethod
  public skipsAListItemsIndentedFenceAndCodeButNotItsParagraphs(): void {
    Assert.areEqual("/work/app/out/item.png,/work/app/out/lazy.png,/work/app/out/out.png", WrittenImageReaderTests.drawn("1. A step:\n\n   ![item](out/item.png)\n\n"
      + "    ```md\n    ![fenced](out/fenced.png)\n    ```\n   lazy ![lazy](out/lazy.png)\n\n       ![coded](out/coded.png)\n\n![out](out/out.png)"));
  }

  @TestMethod
  public readsAListItemsParagraphsUnderItsContentAndAfterANestedList(): void {
    Assert.areEqual("/work/app/out/shot.png", WrittenImageReaderTests.drawn("10. Step:\n\n    ![shot](out/shot.png)"));
    Assert.areEqual("/work/app/out/a.png", WrittenImageReaderTests.drawn("1. Install:\n   - run it\n\n   Output:\n\n    ![out](out/a.png)"));
    Assert.areEqual("", WrittenImageReaderTests.drawn("- a\n  - b\n\n  text\n\n      ![code](out/code.png)"));
  }

  @TestMethod
  public closesAFenceOnlyAtLessThanTheCodeIndent(): void {
    Assert.areEqual("/work/app/out/after.png", WrittenImageReaderTests.drawn("```md\n    ```\n![in](out/in.png)\n```\n![after](out/after.png)"));
  }

  @TestMethod
  public skipsIndentedCodeRightAfterAHeadingOrAFence(): void {
    Assert.areEqual("/work/app/out/y.png", WrittenImageReaderTests.drawn("# Files\n    ![x](out/x.png)\n```\ncode\n```\n    ![z](out/z.png)\n![y](out/y.png)"));
  }

  @TestMethod
  public findsTheProjectFileALinksTargetNamesWithoutItsLineSuffix(): void {
    const reader = new WrittenImageReader();
    const found = (root: string, ...targets: readonly string[]): string => targets.map(t => reader.linkedPathOf(t, root) ?? "null").join(",");

    Assert.areEqual("/work/app/out/notes.md,/work/app/src/a.ts,/work/app/src/a.ts,/work/app/src/a.ts,/work/app/src/b.ts,/work/app/README.md,/work/app/a%20b.txt,"
      + "/work/app/my file.txt", found("/work/app", "out/notes.md", "./src/a.ts:42", "src/a.ts:42:7", "src/a.ts#L10-L20", "src/b.ts#L3C2",
      "/work/app/README.md", "a%20b.txt", "my file.txt"));
    Assert.areEqual("D:\\work\\app\\docs\\guide.md,D:/work/app/x.txt", found("D:\\work\\app\\", "docs\\guide.md", "D:/work/app/x.txt"));
    Assert.areEqual("d:/WORK/App/a.txt,C:/Work/App/b.txt,null,null,/home/a/app/c.txt,/home/a/app/OUT/d.txt",
      found("D:\\work\\app", "d:/WORK/App/a.txt") + "," + found("C:/work/app", "C:/Work/App/b.txt") + ","
      + found("/home/a/app", "/home/a/App/notes.txt", "/HOME/a/app/x.txt", "/home/a/app/c.txt", "OUT/d.txt"));
  }

  @TestMethod
  public findsNoFileForALinkWithASchemeOrOutsideTheProject(): void {
    const reader = new WrittenImageReader();
    const refused = ["", "  ", ":42", "https://example.com/a.txt", "file:///work/app/a.txt", "mailto:me@example.com", "//server/a.txt", "\\\\server\\a.txt",
      "../a.txt", "out/../../a.txt", "/work/other/a.txt", "C:/work/app/a.txt", "a\u0000.txt", "a\n.txt"];

    Assert.areEqual(refused.map(() => "null").join(","), refused.map(t => reader.linkedPathOf(t, "/work/app") ?? "null").join(","));
  }

  @TestMethod
  public findsTheProjectFileALinksTargetNamesWithASlashBeforeItsDrive(): void {
    const reader = new WrittenImageReader();

    Assert.areEqual("D:/work/app/x.txt,D:\\work\\app\\y.png,null", ["/D:/work/app/x.txt", "\\D:\\work\\app\\y.png:12", "/C:/work/app/z.txt"]
      .map(t => reader.linkedPathOf(t, "D:\\work\\app") ?? "null").join(","));
  }

  @TestMethod
  public tellsWhetherALinkOrCodeSpanNamesExactlyTheFileAndNotAnotherWithItsName(): void {
    const reader = new WrittenImageReader();
    const same = (root: string, path: string, ...targets: readonly string[]): string => targets.map(t => reader.isSameFile(t, path, root)).join(",");

    Assert.areEqual("true,true,true,true,true,false,false,false", same("D:\\work\\app", "D:\\work\\app\\out\\chart.png", "out/chart.png", "./OUT/Chart.png",
      "D:/work/app/out/chart.png", "old/../out/chart.png:12", "out%2Fchart.png", "old/chart.png", "chart.png", "out/chart.png.bak"));
    Assert.areEqual("true,false,true", same("/work/app/", "out/chart.png", "/work/app/out/chart.png", "out/Chart.png", " out/chart.png#L2 "));
    Assert.areEqual("false,false", [reader.isSameFile("chart.png", null, "/work/app"), reader.isSameFile("chart.png", "/work/app/chart.png", null)].join(","));
  }

  @TestMethod
  public findsTheLocalFileALinksAbsolutePathNamesInsideAProjectOrNot(): void {
    const reader = new WrittenImageReader();
    const targets = ["/home/a/Pictures/portrait.png", "C:\\Users\\a\\Pictures\\portrait.png", "C:/Users/a/x.png:12", "/C:/Users/a/Pictures/portrait.png",
      "\\D:\\x.txt", "/work/app/notes.md#L3", "/work/other/../a.txt"];

    Assert.areEqual("/home/a/Pictures/portrait.png,C:\\Users\\a\\Pictures\\portrait.png,C:/Users/a/x.png,C:/Users/a/Pictures/portrait.png,D:\\x.txt,"
      + "/work/app/notes.md,/work/other/../a.txt", targets.map(t => reader.localPathOf(t) ?? "null").join(","));
  }

  @TestMethod
  public findsNoLocalFileForARelativeLinkOrOneWithASchemeOrANetworkPath(): void {
    const reader = new WrittenImageReader();
    const refused = ["", "  ", ":42", "out/a.png", "./a.png", "../a.png", "C:a.png", "https://example.com/a.png", "file:///C:/a.png", "mailto:me@example.com",
      "//server/a.png", "\\\\server\\a.png", "/a\u0000.png", "/a\n.png"];

    Assert.areEqual(refused.map(() => "null").join(","), refused.map(t => reader.localPathOf(t) ?? "null").join(","));
  }

  @TestMethod
  public listsTheImageFilesAReplysMarkdownLinksToOnce(): void {
    const message = WrittenImageReaderTests.message([
      ["See [the chart](out/chart.png), [notes](out/notes.md), [web](https://example.com/a.png), ![drawn](out/drawn.png), [up](../up.png) and "
        + "[spaced](out/my%20chart.png).", null],
      ["[line](out/plot.svg:3), `[code](out/code.png)`, [again](./out/chart.png), [escaped](out/a\_b.gif)\n\n[ref]: <out/ref one.webp>", null]
    ]);

    Assert.areEqual("/work/app/out/chart.png,/work/app/out/my chart.png,/work/app/out/plot.svg,/work/app/out/a_b.gif,/work/app/out/ref one.webp",
      new WrittenImageReader().markdownLinkImagePathsOf(message, "/work/app").join(","));
  }

  @TestMethod
  public leavesOutTheImagesACopilotSearchOrReadStepNamesBesideTheOnesTheReplyWrites(): void {
    const listing = ["4k", "opaque", "transparent", "wide"].map(t => `D:\\work\\app\\images\\${t}.png`);
    const paths = WrittenImageReaderTests.named([
      ["Finding files matching **/*", { kind: "search", toolCallId: "s1", status: "completed", files: [], tool: "search",
        rawInput: { pattern: "**/*" }, rawOutput: { files: listing }, content: [{ type: "content", content: { type: "text", text: listing.join("\n") } }] }],
      ["Viewing D:\\work\\app\\images\\wide.png", { kind: "read", toolCallId: "r1", files: ["D:\\work\\app\\images\\wide.png"], tool: "read" }],
      ["Fetching https://example.com/sky.png", { kind: "fetch", toolCallId: "f1", rawOutput: "saved nothing to D:\\work\\app\\sky.png", tool: "fetch" }],
      ["Creating images/autumn.png", { kind: "edit", files: ["D:\\work\\app\\images\\autumn.png"], tool: "edit",
        changes: [{ path: "D:\\work\\app\\images\\autumn.png", kind: "add", diff: "" }] }],
      ["Running convert", { kind: "execute", rawOutput: "wrote D:\\work\\app\\images\\autumn.svg", tool: "execute" }],
      ["I made D:\\work\\app\\images\\autumn.png from the search's D:\\work\\app\\images\\4k.png.", null]
    ], "D:\\work\\app");

    Assert.areEqual("D:\\work\\app\\images\\autumn.svg,D:\\work\\app\\images\\4k.png", paths.join(","));
  }

  @TestMethod
  public leavesOutTheImagesClaudeCodesReadingToolsAndTheirResultsAndCodexsReadOnlyStepsName(): void {
    const paths = WrittenImageReaderTests.named([
      ["Glob **/*.png", { tool: "Glob", input: { pattern: "**/*.png" }, toolUseId: "u1" }],
      ["/work/app/a.png\n/work/app/b.png", { toolUseId: "u1", isError: false }],
      ["Read /work/app/c.png", { tool: "Read", input: { file_path: "/work/app/c.png" }, toolUseId: "u2" }],
      ["Grep", { tool: "Grep", input: { pattern: "png", path: "/work/app/d.png" }, toolUseId: "u3" }],
      ["$ python draw.py", { tool: "Bash", input: { command: "python draw.py" }, toolUseId: "u4" }],
      ["wrote /work/app/drawn.png", { toolUseId: "u4", isError: false }],
      ["$ rg --files\n/work/app/e.png", { command: "rg --files", cwd: "/work/app", exitCode: 0, status: "completed", readOnly: true }],
      ["Web search: /work/app/f.png", { readOnly: true }],
      ["$ magick a.png /work/app/g.png", { command: "magick a.png /work/app/g.png", cwd: "/work/app", exitCode: 0, status: "completed", readOnly: false }]
    ], "/work/app");

    Assert.areEqual("/work/app/drawn.png,/work/app/g.png", paths.join(","));
  }

  @TestMethod
  public keepsAnImageTheReplyWroteWhenAReadOrSearchStepAlsoNamesIt(): void {
    const message = WrittenImageReaderTests.partial(WrittenImageReaderTests.message([
      ["Write /work/app/out.png", { tool: "Write", input: { file_path: "/work/app/out.png", content: "x" }, toolUseId: "u1" }],
      ["Read /work/app/out.png", { tool: "Read", input: { file_path: "/work/app/out.png" }, toolUseId: "u2" }],
      ["Finding files matching *.png", { toolCallId: "s1", tool: "search", rawOutput: { files: ["/work/app/out.png", "/work/app/old.png"] } }],
      ["$ magick in.png /work/app/drawn.png", { command: "magick in.png /work/app/drawn.png", exitCode: 0, status: "completed" }],
      ["$ ls\n/work/app/drawn.png", { command: "ls", exitCode: 0, status: "completed", readOnly: true }]
    ]));
    const reader = new WrittenImageReader();

    Assert.areEqual("/work/app/out.png|/work/app/drawn.png", `${reader.pathsOf(message, "/work/app").join(",")}|${reader.unconfirmedPathsOf(message, "/work/app").join(",")}`);
  }

  @TestMethod
  public keepsTheImagesACodexToolNamedReadSearchOrFetchNamesAndLeavesOutOnlyAnAcpStepsOfThoseKinds(): void {
    const paths = WrittenImageReaderTests.named([
      ["MCP tool img/read (completed)", { server: "img", tool: "read", status: "completed", output: "wrote /work/app/h.png" }],
      ["Tool search (completed)", { tool: "search", status: "completed", output: "wrote /work/app/i.png" }],
      ["Tool fetch (completed)", { tool: "fetch", status: "completed", toolCallId: 3, output: "wrote /work/app/j.png" }],
      ["Viewing /work/app/k.png", { kind: "read", toolCallId: "r1", tool: "read" }]
    ], "/work/app");

    Assert.areEqual("/work/app/h.png,/work/app/i.png,/work/app/j.png", paths.join(","));
  }

  @TestMethod
  public findsNothingInAReplyWithoutImages(): void {
    const message = WrittenImageReaderTests.partial(WrittenImageReaderTests.message([["done", null], ["listed", [1, true, null]]]));

    Assert.areEqual(0, new WrittenImageReader().pathsOf(message, "/home/me/app").length + new WrittenImageReader().unconfirmedPathsOf(message, "/home/me/app").length);
  }

  @TestMethod
  public showsNoImageOnlyTheFoldersCompareFoundSuchAsACheckoutsOrAScripts(): void {
    const message = WrittenImageReaderTests.message([
      ["git checkout main", { files: ["/work/app/clone/icon.png"], source: "workingTree", changes: [{ path: "/work/app/clone/icon.png", kind: "update" },
        { path: "/work/app/clone/logo.svg", kind: "add" }] }],
      ["python plot.py", { files: ["/work/app/out/plot.png"], source: "workingTree", changes: [{ path: "/work/app/out/plot.png", kind: "add", commandOutput: true }] }]
    ]);
    const reader = new WrittenImageReader();

    Assert.areEqual("3|0", `${reader.pathsOf(message, "/work/app").length}|${reader.shownPathsOf(message, "/work/app").length}`);
  }

  @TestMethod
  public showsTheImagesTheReplysOwnWriteToolsWrote(): void {
    const message = WrittenImageReaderTests.message([
      ["edit", { tool: "Write", input: { file_path: "D:/work/app/docs/chart.svg", content: "<svg/>" } }],
      ["Wrote D:\\work\\app\\cloned.png too.", null],
      ["change", { changes: [{ path: "D:\\work\\app\\icon.svg", kind: "add" }, { path: "D:\\work\\app\\gone.png", kind: "delete" }] }],
      ["edit", { tool: "edit", files: ["D:\\work\\app\\shot.png", "D:\\work\\app\\unconfirmed.png", 3] }],
      ["changed", { source: "workingTree", changes: [{ path: "d:\\work\\app\\DOCS\\chart.svg", kind: "add" }, { path: "D:\\work\\app\\shot.png", kind: "add" },
        { path: "D:\\work\\app\\icon.svg", kind: "add" }, { path: "D:\\work\\app\\cloned.png", kind: "add" }] }]
    ]);

    Assert.areEqual("D:/work/app/docs/chart.svg,D:\\work\\app\\icon.svg,D:\\work\\app\\shot.png",
      new WrittenImageReader().shownPathsOf(message, "D:\\work\\app").join(","));
  }

  @TestMethod
  public showsNoImageOfAWriteThatWasDeniedFailedOrUnfinishedAndOneALaterWriteOfTheSameFileWrote(): void {
    const denied = WrittenImageReaderTests.message([
      ["edit", { tool: "Edit", toolUseId: "e1", input: { file_path: "/work/app/logo.svg", old_string: "a", new_string: "b" } }],
      ["denied", { toolUseId: "e1", isError: true, denied: true }],
      ["edit", { tool: "Write", toolUseId: "e2", input: { file_path: "/work/app/flag.svg", content: "<svg/>" } }],
      ["error", { toolUseId: "e2", isError: true }],
      ["change", { status: "failed", files: ["/work/app/codex.svg"], changes: [{ path: "/work/app/codex.svg", kind: "add" }] }],
      ["change", { status: "declined", denied: true, files: ["/work/app/declined.svg"], changes: [{ path: "/work/app/declined.svg", kind: "add" }] }],
      ["edit", { tool: "edit", status: "in_progress", files: ["/work/app/acp.png"] }],
      ["write_file", { tool: "write_file", toolUseId: "l1", input: { path: "/work/app/local.svg" }, isError: true }],
      ["changed", { source: "workingTree", changes: ["logo.svg", "flag.svg", "acp.png", "local.svg", "pi.svg"].map(t => ({ path: `/work/app/${t}`, kind: "add" })) }],
      ["write", { tool: "write", toolUseId: "p1", input: { path: "/work/app/pi.svg", content: "<svg/>" }, isError: false }]
    ]);
    const later = denied.withDetails([...denied.details, new MessageDetail(denied.details.length, DetailKind.FileChange, "edit",
      { tool: "Edit", toolUseId: "e3", input: { file_path: "/work/app/logo.svg", old_string: "a", new_string: "c" } }, "t"),
      new MessageDetail(denied.details.length + 2, DetailKind.Note, "Updated", { toolUseId: "e3", isError: false }, "t"),
      new MessageDetail(denied.details.length + 1, DetailKind.Command, "ls", { files: ["/work/app/local.svg"], input: { path: "/work/app/local.svg" } }, "t")]);
    const reader = new WrittenImageReader();

    Assert.areEqual("7|/work/app/pi.svg|/work/app/logo.svg,/work/app/pi.svg", [reader.pathsOf(denied, "/work/app").length,
      reader.shownPathsOf(denied, "/work/app").join(","), reader.shownPathsOf(later, "/work/app").join(",")].join("|"));
  }

  @TestMethod
  public showsNoImageOfAToolCallWithNoAnswerButOneWhoseCallSucceededBeforeAnotherFailed(): void {
    const message = WrittenImageReaderTests.message([
      ["edit", { tool: "Edit", toolUseId: "u1", input: { file_path: "/work/app/waiting.svg", old_string: "a", new_string: "b" } }],
      ["edit", { tool: "Edit", toolUseId: "d1", input: { file_path: "/work/app/done.svg", old_string: "a", new_string: "b" } }],
      ["Updated", { toolUseId: "d1", isError: false }],
      ["change", { toolUseId: "c1", status: "completed", changes: [{ path: "/work/app/changed.svg", kind: "add" }] }],
      ["$ npm test", { tool: "Bash", toolUseId: "b1", input: { command: "npm test" } }],
      ["1 failed", { toolUseId: "b1", isError: true }]
    ]);

    Assert.areEqual("/work/app/done.svg,/work/app/changed.svg", new WrittenImageReader().shownPathsOf(message, "/work/app").join(","));
  }

  @TestMethod
  public readsTheChangesOfAReplyThatWroteNoImageOnlyOnce(): void {
    let reads = 0;
    const counted = (path: string): Message => WrittenImageReaderTests.message([["change", { changes: [{
      path, kind: "add", get diff(): string {
        reads++;
        return "+<svg/>\n";
      }
    }] }]]);
    const [code, image] = [counted("/work/app/chart.ts"), counted("/work/app/chart.svg")];
    reads = 0;

    const none = new WrittenImageReader().shownPathsOf(code, "/work/app");

    Assert.areEqual("0|1|/work/app/chart.svg", `${none.length}|${reads}|${new WrittenImageReader().shownPathsOf(image, "/work/app").join(",")}`);
  }

  private static drawn(text: string): string {
    return new WrittenImageReader().markdownImagePathsOf(WrittenImageReaderTests.message([[text, null]]), "/work/app").join(",");
  }

  private static named(details: readonly (readonly [string, JsonValue])[], rootPath: string): readonly string[] {
    return new WrittenImageReader().unconfirmedPathsOf(WrittenImageReaderTests.partial(WrittenImageReaderTests.message(details)), rootPath);
  }

  private static partial(message: Message): Message {
    return message.withDetails([...message.details, new MessageDetail(message.details.length, DetailKind.Note, "partial", { partialEvidence: true }, "t")]);
  }

  private static message(details: readonly (readonly [string, JsonValue])[]): Message {
    return new Message("m", "c", 0, MessageAuthor.User, null, MessageStatus.Completed,
      details.map(([text, payload], i) => new MessageDetail(i, DetailKind.FileChange, text, payload, "t")), null, "t", null, "t");
  }
}
