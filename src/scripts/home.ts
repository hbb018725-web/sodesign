import { mountStory } from './brand-story';
import { watchThings } from './three-things';

const story = document.querySelector<HTMLElement>('[data-bs]');
const things = document.querySelector<HTMLElement>('[data-things]');
if (story) mountStory(story);
if (things) watchThings(things);
