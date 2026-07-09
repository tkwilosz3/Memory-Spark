import { MediaItem } from "./types";

export interface StoryPrompt {
  id: string;
  text: string;
}

export const STORY_TEMPLATES: string[] = [
  "What do you love about {name}?",
  "This looks like a happy day. What do you think was happening?",
  "What would you like to tell {name} right now?",
  "Does this remind you of the {era}? What was that time like?",
];

export function storyPromptFor(media: MediaItem, sessionCount: number): StoryPrompt {
  const index = sessionCount % STORY_TEMPLATES.length;
  const template = STORY_TEMPLATES[index];
  const text = template.replaceAll("{name}", media.personName).replaceAll("{era}", media.era);
  return { id: `sp-${index}`, text };
}
