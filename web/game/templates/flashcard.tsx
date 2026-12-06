'use client';
import { type BoardProps, type TemplateDef, type VItem } from '../core';
import { ClassBoard } from './vocab';

function Board({ items, api }: BoardProps) {
  return <ClassBoard items={items.filter((x): x is VItem => x.type === 'v' && !!x.meaning)} api={api} modes={['meaning', 'word']} />;
}

export const flashcard: TemplateDef = {
  key: 'flashcard', name: 'Flashcard', source: 'vocab', minItems: 5, teamsMin: 0, teamsMax: 0, usesTimer: false, counts: true, perItem: 2, Board,
  description: 'Thẻ từ cho cả lớp: hiện từ, phiên âm và giọng đọc; cả lớp chọn nghĩa đúng trong 4 đáp án A–D.',
  rules: ['Mỗi thẻ hiện một từ. Cả lớp đọc to rồi chọn nghĩa đúng trong 4 đáp án A–D.', 'Bấm Nghe phát âm (phím S) để nghe từ.', 'Hết thẻ thì xem cả lớp chọn đúng bao nhiêu từ.'],
};
