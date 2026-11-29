// Publishes the reusable part of each prompt in docs/ (between its two `---` rules) under
// assets/, the only folder the app may read at runtime. Run after editing a prompt:
//   npm run sync:prompt
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const PROMPT_SOURCE = 'docs/board-html-prompt.md';
export const PROMPT_ASSET = 'assets/data/board-html-prompt.md';
export const RESTRUCTURE_SOURCE = 'docs/project-restructure-prompt.md';
export const RESTRUCTURE_ASSET = 'assets/data/project-restructure-prompt.md';
export const TIMELINE_SOURCE = 'docs/project-timeline-prompt.md';
export const TIMELINE_ASSET = 'assets/data/project-timeline-prompt.md';
const PROMPTS = [
  [PROMPT_SOURCE, PROMPT_ASSET],
  [RESTRUCTURE_SOURCE, RESTRUCTURE_ASSET],
  [TIMELINE_SOURCE, TIMELINE_ASSET],
];

/** @param {string} markdown @returns {string} */
export function promptText(markdown) {
  const parts = markdown.replace(/\r\n/g, '\n').split(/^---\s*$/m);
  if (parts.length < 3) throw new Error('The prompt must sit between two --- rules.');
  return parts.slice(1, -1).join('---').trim() + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [source, asset] of PROMPTS) {
    await fs.writeFile(asset, promptText(await fs.readFile(source, 'utf8')));
    console.log('Wrote ' + asset);
  }
}
