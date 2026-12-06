import { sb, must, configured } from './supabase';
import { itemsFor } from './data';
import { DEMO_QUESTIONS, DEMO_VOCAB } from './demo';
import type { Game, Grade, Lesson, Question, Template, Vocab } from './types';
import type { Item } from '@/game/core';
import { TEMPLATES } from '@/game/registry';

export type LoadedGame = {
  error?: string; title: string; subtitle: string; rules: string[]; items: Item[]; key: string;
  settings: Game['settings']; back: string; game?: Game; lesson?: Lesson | null;
};

export const fallbackTpl = (key: string): Template => {
  const d = TEMPLATES[key];
  return { key, name: d?.name || key, description: d?.description || '', default_rules: d?.rules || [], content_source: d?.source || 'questions', content_kinds: d?.kinds || [], min_items: d?.minItems || 1, teams_min: d?.teamsMin || 0, teams_max: d?.teamsMax || 0, sort_order: 0 };
};

const empty = (error: string): LoadedGame => ({ error, title: '', subtitle: '', rules: [], items: [], key: '', settings: {}, back: '/' });

/** Tải một trò chơi (hoặc bản chơi thử demo-<mẫu>) cùng nội dung của bài */
export async function loadGame(id: string): Promise<LoadedGame> {
  if (id.startsWith('demo-')) {
    const key = id.slice(5);
    const tpl = configured ? (await must(sb.from('game_templates').select('*').eq('key', key).maybeSingle()) as Template | null) || fallbackTpl(key) : fallbackTpl(key);
    return { title: tpl.name, subtitle: 'Chơi thử với dữ liệu mẫu (Lớp 8 · Unit 5)', rules: tpl.default_rules, items: itemsFor(tpl, null, DEMO_QUESTIONS, DEMO_VOCAB), key, settings: {}, back: '/mau' };
  }
  if (!configured) throw new Error('Chưa kết nối Supabase.');
  const game = await must(sb.from('games').select('*').eq('id', id).maybeSingle()) as Game | null;
  if (!game) return empty('Không tìm thấy trò chơi này.');
  const [tpl, lesson, qs, vs] = await Promise.all([
    must(sb.from('game_templates').select('*').eq('key', game.template_key).maybeSingle()),
    must(sb.from('lessons').select('*').eq('id', game.lesson_id).maybeSingle()),
    must(sb.from('questions').select('*').eq('lesson_id', game.lesson_id).order('position').order('id')),
    must(sb.from('vocab_items').select('*').eq('lesson_id', game.lesson_id).order('position').order('id')),
  ]);
  const l = lesson as Lesson | null;
  const grade = l?.grade_id ? await must(sb.from('grades').select('*').eq('id', l.grade_id).maybeSingle()) as Grade | null : null;
  const t = (tpl as Template | null) || fallbackTpl(game.template_key);
  return {
    title: game.title, subtitle: l ? `${grade?.name || ''} · Unit ${l.unit}: ${l.title}` : '', rules: game.rules?.length ? game.rules : t.default_rules,
    items: itemsFor(t, game, qs as Question[], vs as Vocab[]), key: game.template_key, settings: game.settings || {}, back: `/b/${game.lesson_id}`, game, lesson: l,
  };
}

/** Lưu kết quả một trận */
export async function saveSession(game: Game, teams: { name: string; score: number }[], cls: string, tiles: number) {
  const { error } = await sb.from('game_sessions').insert({ game_id: game.id, lesson_id: game.lesson_id, class_name: cls || null, teams, tiles_played: tiles });
  return !error;
}
