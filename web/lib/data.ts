import type { Item } from '@/game/core';
import type { Game, Question, Template, Vocab } from './types';

export function qToItem(q: Question): Item {
  return {
    type: 'q', id: 'q' + q.id, kind: q.kind, category: q.category, points: q.points, prompt: q.prompt || '',
    options: q.options, answer: q.answer, answerText: q.answer_text, explanation: q.explanation || '',
    passage: q.passage, passageLabel: q.passage_label, no: q.worksheet_no,
  };
}
export function vToItem(v: Vocab): Item {
  return { type: 'v', id: 'v' + v.id, word: v.word, pos: v.pos || '', ipa: v.ipa || '', meaning: v.meaning_vi || '', example: v.example || '', image: v.image_url || '', audio: v.audio_url || '', video: v.video_url || '', emoji: v.emoji || '' };
}

/** Lấy nội dung cho một trò chơi theo nguồn của template và bộ lọc loại câu hỏi */
export function itemsFor(tpl: Pick<Template, 'content_source' | 'content_kinds'> & { key?: string }, game: Pick<Game, 'item_filter'> | null, qs: Question[], vs: Vocab[]): Item[] {
  // Thi nấu ăn: dùng cả từ vựng lẫn câu trắc nghiệm A–D của bài
  if (tpl.key === 'cook') return [...vs.map(vToItem), ...qs.filter(q => q.kind === 'mcq' && q.status !== 'draft').map(qToItem)];
  if (tpl.content_source === 'vocab') return vs.map(vToItem);
  const allowed = tpl.content_kinds?.length ? tpl.content_kinds : ['mcq'];
  const kinds = game?.item_filter?.kinds?.length ? game.item_filter.kinds.filter(k => allowed.includes(k)) : allowed;
  return qs.filter(q => kinds.includes(q.kind) && q.status !== 'draft').map(qToItem);
}

/** Đếm nội dung sẵn có của một bài theo từng loại */
export function contentCount(qs: Question[], vs: Vocab[]) {
  const c: Record<string, number> = { vocab: vs.length, mcq: 0, tf: 0, fill: 0, speak: 0 };
  qs.forEach(q => { c[q.kind] = (c[q.kind] || 0) + 1; });
  return c;
}
