/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { TitleLanguage } from "@noldova/teamrun.core";

@TestClass
export class TitleLanguageTests {
  private static readonly englishOpening: string =
    "Read /tmp/teamrun-title/marker.txt and reply with its contents only. Then write the word done into /tmp/teamrun-title/proof.txt with your Write tool.";

  @TestMethod
  @TestData("Lecture de marqueur et écriture de preuve")
  @TestData("Lies die Markierung und schreib den Beweis")
  @TestData("Lee el marcador y escribe la prueba")
  @TestData("Leggi il marcatore e scrivi che è fatto")
  @TestData("Leia o marcador e escreva não feito")
  @TestData("Lees het bestand en schrijf een bewijs")
  public refusesATitleWhoseCommonWordsNameAnotherLanguage(title: string): void {
    Assert.isFalse(TitleLanguage.fits(title, TitleLanguageTests.englishOpening));
  }

  @TestMethod
  @TestData("Read marker and write proof")
  @TestData("Running a delayed build check")
  @TestData("Marker proof")
  @TestData("2026")
  @TestData("the et")
  public takesATitleInTheOpeningsLanguageOrWithNoLanguageOfItsOwn(title: string): void {
    Assert.isTrue(TitleLanguage.fits(title, TitleLanguageTests.englishOpening));
  }

  @TestMethod
  public takesATitleInTheLanguageOfAnOpeningThatIsntEnglish(): void {
    Assert.isTrue(TitleLanguage.fits("Lecture du marqueur et écriture", "Lis le fichier /tmp/marker.txt et écris la preuve dans un autre fichier"));
    Assert.isFalse(TitleLanguage.fits("Read the marker and write proof", "Lis le fichier /tmp/marker.txt et écris la preuve dans un autre fichier"));
    Assert.isTrue(TitleLanguage.fits("Чтение файла и запись", "Прочитай файл /tmp/marker.txt и запиши ответ"));
    Assert.isFalse(TitleLanguage.fits("Read the file and write", "Прочитай файл /tmp/marker.txt и запиши ответ"));
  }

  @TestMethod
  public takesATitleInTheLanguageOfAnOpeningsProseAboveEnglishCodeOrALog(): void {
    Assert.isTrue(TitleLanguage.fits("Warum die Schleife nicht summiert",
      "Bitte erkläre, warum dieser Code nicht läuft:\nfor (const item of items) { this.total += item.price; } return this.total;"));
    Assert.isTrue(TitleLanguage.fits("Échec du test avec une valeur non définie",
      "Pourquoi ce test échoue ? Voici le journal :\nError: expected the value to be defined\n    at Object.<anonymous> (src/app.test.ts:12:5)\n    at the runner"));
  }

  @TestMethod
  public takesAShortTitleWhoseOneWordMarksAnotherLanguageWhenTheOpeningHasThatWord(): void {
    Assert.isTrue(TitleLanguage.fits("Add MIT license file", "Please add an MIT license file to the root of the repo"));
    Assert.isTrue(TitleLanguage.fits("Fix y axis labels", "The y axis labels overlap the chart, can you fix them?"));
  }

  @TestMethod
  public refusesATitleInAScriptTheOpeningNeverUses(): void {
    Assert.isFalse(TitleLanguage.fits("マーカーを読む", TitleLanguageTests.englishOpening));
    Assert.isFalse(TitleLanguage.fits("Read the marker", "マーカーを読んで、証明を書いてください"));
    Assert.isTrue(TitleLanguage.fits("マーカーを読む", "マーカーを読んで、/tmp/proof.txt に書いてください"));
    Assert.isTrue(TitleLanguage.fits("Read the marker", "12345"));
  }

  @TestMethod
  public takesAnyTitleWhenTheOpeningsCommonWordsNameNoSingleLanguage(): void {
    Assert.isTrue(TitleLanguage.fits("Lecture de marqueur et écriture", "npm test fails on marker"));
    Assert.isTrue(TitleLanguage.fits("Lecture de marqueur et écriture", "the et"));
  }
}
