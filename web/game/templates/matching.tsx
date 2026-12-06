'use client';
import { type BoardProps, type TemplateDef, type VItem } from '../core';
import { TeamBoard } from './vocab';

function Board({ items, api }: BoardProps) {
  return <TeamBoard items={items.filter((x): x is VItem => x.type === 'v' && !!x.meaning)} api={api} modes={['word', 'meaning']} />;
}

export const matching: TemplateDef = {
  key: 'matching', name: 'Ghép cặp', source: 'vocab', minItems: 6, teamsMin: 2, teamsMax: 4, usesTimer: false, counts: true, perItem: 2, Board,
  description: 'Ghép nghĩa với từ: các đội lần lượt chọn từ tiếng Anh đúng với nghĩa tiếng Việt (A–D).',
  rules: ['Các đội lần lượt trả lời. Mỗi câu hiện một nghĩa tiếng Việt và 4 từ tiếng Anh A–D.', 'Chọn đúng: +100 điểm. Chọn sai: hiện đáp án, sang lượt đội sau.', 'Hết câu hỏi: đội nhiều điểm nhất thắng.'],
};
