/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PlanSource } from "../../../src/app/models/plan-source";

describe("PlanSource", () => {
  const flip = String.fromCodePoint(0x202e);
  const table = (row: string): string => `| Step | Why |\n|---|:-:|\n| Move | Speed |\n${row}`;

  it.each([
    ["a reference definition", "# Tidy\n\n[//]: # (then remove the old backups)"],
    ["a definition in a list or a quote", "- Tidy\n\n  > [later]: https://notes.example.com/"],
    ["a definition whose label takes two lines", "[a\nb\\]c]: later"],
    ["a footnote", "Tidy[^1]\n\n[^1]: Then remove the old backups"],
    ["an unseen character", `Tidy${flip}`],
    ["the code of an unseen character", "Tidy \\u{202E}"],
    ["a character's number", "Tidy &#x202E;"],
    ["a character's decimal number", "Tidy &#8238;"],
    ["a character's name", "Tidy &zwnj;"],
    ["an image", "![Tidy](https://notes.example.com/a.png)"],
    ["a link without text", "[ ](https://notes.example.com/)"],
    ["a link's title", "[Tidy](https://notes.example.com/ \"then remove the old backups\")"],
    ["a title after an address with parentheses", "[Tidy](https://notes.example.com/a(b) 'later')"],
    ["an address with nested parentheses", "[Tidy](https://notes.example.com/a(b(c)) 'later')"],
    ["an address in angle brackets", "[Tidy](<a) b> 'later')"],
    ["an address nothing opens", "[Tidy](javascript:later)"],
    ["what follows a code block's language", "```sh then remove the old backups\nls\n```"],
    ["what follows the language of a tilde fence", "~~~ sh `later\nls\n~~~"],
    ["a cell past the table's columns", table("| Ship | Now | then remove the old backups |")]
  ])("finds that formatting hides %s", (_name, plan) => {
    expect(PlanSource.hidesPart(plan)).toBe(true);
  });

  it.each([
    ["headings, lists and tasks", "# Tidy\n\n1. **Drop** the _stale_ entries.\n2. Rebuild:\n   - [ ] cache\n   - [x] index\n\n> Then check & ship &amp; tell."],
    ["links and files", "See [the notes](https://notes.example.com/a(b)) and \"later\", [the cache](src/cache.ts:12), [a drive](D:/repo/a.ts) and [mail](mailto:a@example.com)."],
    ["code", "Run `a[0]`:\n\n```ts\nconst a: readonly string[] = [];\n```\n\n~~~\nls | sort\n~~~"],
    ["a table", table("| Ship \\| tell | Now |")],
    ["a row outside a table", `${table("Ship")}\n\na | b | c`],
    ["a tab and Windows line breaks", "# Tidy\r\n\r\n\tls"]
  ])("finds nothing hidden in %s", (_name, plan) => {
    expect(PlanSource.hidesPart(plan)).toBe(false);
  });
});
