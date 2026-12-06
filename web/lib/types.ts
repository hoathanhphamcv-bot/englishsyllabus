export type Grade = { id: string; name: string; short: string; curriculum: string; color: string; sort_order: number };
export type Lesson = {
  id: string; grade_id: string | null; unit: number; title: string; summary: string | null;
  topic_tags: string[] | null; published: boolean; updated_at?: string; owner_id?: string | null;
};
export type Vocab = {
  id: number; lesson_id: string; position: number; word: string; pos: string | null; ipa: string | null;
  meaning_vi: string | null; example: string | null; image_url: string | null; audio_url: string | null; video_url?: string | null; emoji?: string | null;
};
export type QKind = 'mcq' | 'tf' | 'fill' | 'speak';
export type Question = {
  id: number; lesson_id: string; position: number; kind: QKind; category: string; points: number; prompt: string;
  options: string[] | null; answer: number | null; answer_text: string | null; explanation: string | null;
  worksheet_no: number | null; passage_label: string | null; passage: string | null;
  source?: 'manual' | 'ai'; status?: 'ready' | 'draft';
};
export type Template = {
  key: string; name: string; description: string; default_rules: string[]; content_source: 'questions' | 'vocab';
  content_kinds: string[]; min_items: number; teams_min: number; teams_max: number; sort_order: number;
};
export type GameSettings = { time?: number; mode?: 'q' | 'm' | 'f'; teams?: number; count?: number; url?: string };
export type ItemFilter = { kinds?: string[] };
export type Game = {
  id: string; lesson_id: string; template_key: string; title: string; rules: string[]; settings: GameSettings;
  item_filter: ItemFilter; players: string; duration: string; is_favorite: boolean; published: boolean; practice?: boolean; owner_id?: string | null;
};
export type Stage = 'warmup' | 'presentation' | 'practice' | 'production' | 'wrapup';
export type PlanStep = { stage: Stage; minutes: number; activity: string; game_id: string | null; note: string };
export type LessonPlan = {
  id: string; lesson_id: string; title: string; class_name: string; minutes: number; objectives: string[];
  steps: PlanStep[]; published: boolean; created_at?: string; updated_at?: string; owner_id?: string | null;
};
/** 5 bước của một tiết (mặc định 45 phút) */
export const STAGES: { key: Stage; name: string; vi: string; minutes: number; hint: string }[] = [
  { key: 'warmup', name: 'Warm-up', vi: 'Khởi động', minutes: 5, hint: 'Gợi hứng thú, ôn bài cũ' },
  { key: 'presentation', name: 'Presentation', vi: 'Giới thiệu', minutes: 10, hint: 'Từ vựng, mẫu câu mới' },
  { key: 'practice', name: 'Practice', vi: 'Luyện tập', minutes: 15, hint: 'Trò chơi, bài tập có kiểm soát' },
  { key: 'production', name: 'Production', vi: 'Vận dụng', minutes: 10, hint: 'Học sinh tự làm, phiếu trắc nghiệm' },
  { key: 'wrapup', name: 'Wrap-up', vi: 'Tổng kết', minutes: 5, hint: 'Chốt kiến thức, giao bài' },
];
export const stageOf = (k: string) => STAGES.find(s => s.key === k) || STAGES[0];
export type TeamScore = { name: string; score: number };
export type Session = {
  id: number; game_id: string | null; lesson_id: string | null; class_name: string | null;
  teams: TeamScore[]; tiles_played: number | null; played_at: string;
};
export const CAT: Record<string, string> = {
  vocab: 'Từ vựng', ctx: 'Từ vựng trong câu', form: 'Từ loại', gram: 'Ngữ pháp', para: 'Câu đồng nghĩa',
  read: 'Đọc hiểu', speak: 'Thử thách nói', listen: 'Nghe', pron: 'Phát âm',
};
export const KIND_LABEL: Record<QKind, string> = { mcq: 'Trắc nghiệm', tf: 'Đúng / Sai', fill: 'Điền từ', speak: 'Thử thách nói' };

/** Hồ sơ tài khoản (bảng profiles) */
export type Profile = {
  id: string; email: string; full_name: string; role: 'admin' | 'teacher'; status: 'pending' | 'active' | 'locked';
  created_at: string; approved_at?: string | null; approved_by?: string | null; legacy?: boolean;
};
