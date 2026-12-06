import type { TemplateDef } from './core';
import { lixi } from './templates/lixi';
import { flashcard } from './templates/flashcard';
import { quiz } from './templates/quiz';
import { matching } from './templates/matching';
import { hangman } from './templates/hangman';
import { wheel } from './templates/wheel';
import { cook } from './templates/cook';
import { crossword } from './templates/crossword';
import { connect } from './templates/connect';
import { bubble } from './templates/bubble';
import { wordwall } from './templates/wordwall';

/** Thêm template mới: viết file trong templates/ rồi thêm vào đây và vào bảng game_templates */
export const TEMPLATES: Record<string, TemplateDef> = { lixi, flashcard, quiz, matching, hangman, wheel, cook, crossword, connect, bubble, wordwall };
