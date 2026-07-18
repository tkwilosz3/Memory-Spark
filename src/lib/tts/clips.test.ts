import { describe, expect, it } from "vitest";
import { CLIPS } from "./clips";
import { SAYINGS, CROSSWORDS, TOT_PAIRS, SEARCH_WORDS, seasonForMonth } from "../banks";
import { SAMPLE_FAMILY } from "../sample-family";
import { STORY_TEMPLATES } from "../prompts";
import { NAME_FREE_FALLBACK_TARGETS } from "../speech";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Mirrors FinishSaying.tsx's completedSaying(). */
function completedSaying(prompt: string, answer: string): string {
  const full = prompt.replace("___", answer);
  return /[.!?]$/.test(full) ? full : `${full}.`;
}

function expectClip(text: string) {
  expect(CLIPS[text], `missing CLIPS entry for: ${JSON.stringify(text)}`).toBeTruthy();
}

describe("tts clip coverage", () => {
  it("has a clip for every SAYINGS spoken prompt and completed saying", () => {
    for (const s of SAYINGS) {
      expectClip(`Finish the saying. ${s.prompt.replace("___", "blank")}.`);
      expectClip(completedSaying(s.prompt, s.answer));
    }
  });

  it("has a clip for every crossword clue and win line", () => {
    for (const c of CROSSWORDS) {
      expectClip(`Find the missing word. ${c.clue}.`);
      expectClip(`That's it! ${c.answer}!`);
    }
  });

  it("has a clip for every ThisOrThat question", () => {
    for (const p of TOT_PAIRS) {
      expectClip(p.question);
    }
  });

  it("has a clip for every search-word prompt", () => {
    for (const w of SEARCH_WORDS) {
      expectClip(`Can you find the word ${w}?`);
      expectClip(`Take your time. Can you find the word ${w}?`);
    }
  });

  it("has a clip for every story-template resolution across SAMPLE_FAMILY", () => {
    for (const person of SAMPLE_FAMILY) {
      for (const template of STORY_TEMPLATES) {
        const text = template.replaceAll("{name}", person.personName).replaceAll("{era}", person.era);
        expectClip(text);
      }
    }
  });

  it("has clips for StoryMoment statics", () => {
    expectClip("No rush. Or we can just look together.");
    expectClip("That's alright. Just looking together is lovely.");
    expectClip("Thank you for sharing that.");
  });

  it("has a season prompt for every month and a win line for every season", () => {
    for (let m = 0; m < 12; m++) {
      const season = seasonForMonth(m).season;
      expectClip(`It's ${MONTH_NAMES[m]}. Which of these feels like ${season} to you?`);
    }
    for (const season of ["spring", "summer", "autumn", "winter"]) {
      expectClip(`Yes! Beautiful ${season} weather.`);
    }
  });

  it("has a 'You found {name}!' clip for every SAMPLE_FAMILY member", () => {
    for (const person of SAMPLE_FAMILY) {
      expectClip(`You found ${person.personName}!`);
    }
  });

  it("has clips for the V3 check-in and greeting lines", () => {
    expectClip("Welcome back! It's so good to see you. Let's look at some wonderful memories together.");
    expectClip("Shall we look at another one?");
    expectClip("Yes, another");
    expectClip("All done");
  });

  it("has a clip for every name-free fallback target (custom names/eras)", () => {
    for (const target of NAME_FREE_FALLBACK_TARGETS) expectClip(target);
  });

  it("has the MemoryPairs/CrosswordLite/FinishSaying/SeasonSense/ThisOrThat static lines", () => {
    expectClip("Let's find the matching pairs. Tap a card to turn it over.");
    expectClip("Take your time. Tap a card to turn it over.");
    expectClip("Take your time. Which word fits?");
    expectClip("Take your time. Any one you like.");
    expectClip("That's a lovely season too!");
    expectClip("Take your time. Which one do you like?");
    expectClip("Lovely choice!");
  });
});
