/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ShellWords {
  public static posix(line: string): string[] {
    const words: string[] = [];
    let word: string | null = null;
    for (let i = 0; i < line.length; i++) {
      const letter = line.charAt(i);
      if (letter === " ") {
        if (!Object.isNull(word))
          words.push(word);
        word = null;
      }
      else if (letter === "'") {
        const end = line.indexOf("'", i + 1);
        word = `${word ?? ""}${line.slice(i + 1, end)}`;
        i = end;
      }
      else if (letter === "\\") {
        word = `${word ?? ""}${line.charAt(i + 1)}`;
        i++;
      }
      else
        word = `${word ?? ""}${letter}`;
    }
    return Object.isNull(word) ? words : [...words, word];
  }

  public static powerShell(line: string): string[] {
    const words: string[] = [];
    let word: string | null = null;
    for (let i = 0; i < line.length; i++) {
      const letter = line.charAt(i);
      if (letter === " ") {
        if (!Object.isNull(word))
          words.push(word);
        word = null;
      }
      else if (letter === "'") {
        let text = "";
        for (i++; i < line.length; i++)
          if (line.charAt(i) === "'" && line.charAt(i + 1) === "'") {
            text += "'";
            i++;
          }
          else if (line.charAt(i) === "'")
            break;
          else
            text += line.charAt(i);
        word = `${word ?? ""}${text}`;
      }
      else
        word = `${word ?? ""}${letter}`;
    }
    return Object.isNull(word) ? words : [...words, word];
  }
}
