/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandWords } from "@noldova/teamrun.core";

@TestClass
export class CommandWordsTests {
  @TestMethod
  public collectsTheWordsOfACommandAndDropsTheOneItIsRedirectedTo(): void {
    const words = new CommandWords();
    const starts = [words.isAtStart];
    words.add("a");
    starts.push(words.isAtStart);
    words.endWord();
    starts.push(words.isAtStart);
    words.add("2");
    words.redirect();
    words.endWord();
    words.add("out");
    words.endWord();
    words.add("b");
    words.add("c");
    const word = words.word;
    words.endCommand();
    words.redirect();
    starts.push(words.isAtStart);
    words.endCommand();
    starts.push(words.isAtStart);
    words.include([["d"]]);

    Assert.areEqual("true,false,false,false,true", starts.join());
    Assert.areEqual("bc", word);
    Assert.areEqual("a+bc,d", words.commands.map(t => t.join("+")).join());
  }
}
