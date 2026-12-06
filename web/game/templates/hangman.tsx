'use client';
import { type BoardProps, type TemplateDef, type VItem } from '../core';
import { TeamBoard } from './vocab';

function Board({ items, api }: BoardProps) {
  return <TeamBoard items={items.filter((x): x is VItem => x.type === 'v' && !!x.meaning && /[a-z]/i.test(x.word))} api={api} modes={['spell']} />;
}

export const hangman: TemplateDef = {
  key: 'hangman', name: 'Đoán từ', source: 'vocab', minItems: 5, teamsMin: 2, teamsMax: 4, usesTimer: false, counts: true, perItem: 1, Board,
  description: 'Đoán cách viết: dựa vào nghĩa tiếng Việt, các đội chọn cách viết đúng của từ trong 4 đáp án A–D.',
  rules: ['Các đội lần lượt trả lời. Mỗi câu hiện nghĩa tiếng Việt và 4 cách viết A–D, chỉ một cách đúng.', 'Chọn đúng: +100 điểm. Chọn sai: hiện đáp án, sang lượt đội sau.', 'Hết câu hỏi: đội nhiều điểm nhất thắng.'],
};
