'use client';
import { useEffect, useState } from 'react';
import { shuffle } from '@/lib/util';
import { speak, type Api, type QItem, type VItem } from '../core';
import { QBody } from './common';

/** Ba kiểu câu trắc nghiệm tạo từ danh sách từ vựng của bài */
export type VMode = 'meaning' | 'word' | 'spell';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const VOW = 'aeiou';
const rnd = (n: number) => Math.floor(Math.random() * n);

/** Ba cách viết sai, giống thật: đảo hai chữ cạnh nhau, đổi nguyên âm, thêm/bớt phụ âm đôi, bỏ một chữ */
export function misspell(w: string): string[] {
  const out = new Set<string>();
  // Không đụng tới chữ cái đầu mỗi từ để phương án sai trông giống thật
  const idx = [...w].map((c, i) => (/[a-z]/i.test(c) && i > 0 && /[a-z]/i.test(w[i - 1]) ? i : -1)).filter(i => i >= 0);
  if (idx.length < 3) return [];
  for (let t = 0; t < 400 && out.size < 6; t++) {
    const a = [...w]; const i = idx[rnd(idx.length)]; const k = rnd(4); const lo = a[i].toLowerCase();
    if (k === 0) { const j = i + 1; if (j < a.length && /[a-z]/i.test(a[j]) && a[j].toLowerCase() !== lo) [a[i], a[j]] = [a[j], a[i]]; else continue; }
    else if (k === 1) { if (!VOW.includes(lo)) continue; const v = VOW.replace(lo, ''); a[i] = v[rnd(v.length)]; }
    else if (k === 2) { if (i > 0 && a[i - 1].toLowerCase() === lo) a.splice(i, 1); else if (!VOW.includes(lo)) a.splice(i, 0, a[i]); else continue; }
    else { if (idx.length < 5 || i === a.length - 1) continue; a.splice(i, 1); }
    const s = a.join('');
    if (norm(s) !== norm(w)) out.add(s);
  }
  return shuffle([...out]).slice(0, 3);
}

function others(v: VItem, all: VItem[], pick: (x: VItem) => string) {
  const seen = new Set([norm(pick(v))]); const res: string[] = [];
  for (const x of shuffle(all)) { const s = pick(x); if (s && !seen.has(norm(s))) { seen.add(norm(s)); res.push(s); } if (res.length === 3) break; }
  return res;
}

/** Tạo một câu trắc nghiệm A–D từ một từ vựng */
export function vocabQ(v: VItem, all: VItem[], mode: VMode): QItem | null {
  const right = mode === 'meaning' ? v.meaning : v.word;
  if (!right) return null;
  const wrong = mode === 'meaning' ? others(v, all, x => x.meaning) : mode === 'word' ? others(v, all, x => x.word) : misspell(v.word);
  if (wrong.length < 1) return null;
  const options = shuffle([right, ...wrong]);
  const prompt = mode === 'meaning' ? `Nghĩa của “${v.word}” là gì?`
    : mode === 'word' ? `Từ nào có nghĩa là “${v.meaning}”?`
    : `Chọn cách viết đúng của từ có nghĩa “${v.meaning}”.`;
  const ex = [`${v.word}${v.ipa ? ' ' + v.ipa : ''}${v.pos ? ` (${v.pos})` : ''}: ${v.meaning || ''}.`, v.example].filter(Boolean).join(' ');
  return { type: 'q', id: `v${v.id}-${mode}`, kind: 'mcq', category: 'vocab', points: 100, prompt, options, answer: options.indexOf(right), answerText: null, explanation: ex, passage: null, passageLabel: null, no: null };
}

type St = { wrong: number[]; right: number | null; done: boolean };
const fresh = (): St => ({ wrong: [], right: null, done: false });
type VQ = { v: VItem; q: QItem; mode: VMode };

/** Tạo danh sách câu: đi hết các từ với kiểu thứ nhất, thiếu thì thêm kiểu thứ hai…; n = 0 là lấy tất cả */
export function buildVocab(items: VItem[], modes: VMode[], n: number): VQ[] {
  const out: VQ[] = [];
  for (const mode of modes) {
    for (const v of shuffle(items)) { const q = vocabQ(v, items, mode); if (q) out.push({ v, q, mode }); }
    if (n && out.length >= n) break;
  }
  return n ? out.slice(0, n) : out;
}

/** Cả lớp: thẻ từ + chọn đáp án đúng (Flashcard) */
export function ClassBoard({ items, api, modes }: { items: VItem[]; api: Api; modes: VMode[] }) {
  const n = api.settings.count;
  const [list, setList] = useState(() => buildVocab(items, modes, n));
  const [i, setI] = useState(0);
  const [st, setSt] = useState<St>(fresh);
  const [ok, setOk] = useState(0);
  const [fin, setFin] = useState(false);
  const cur = list[i];

  const pick = (k: number) => {
    if (!cur || st.done) return;
    api.mark();
    if (k === cur.q.answer) { api.sound.ok(); api.confetti(40); setOk(x => x + 1); setSt({ wrong: [], right: k, done: true }); }
    else { api.sound.no(); setSt({ wrong: [k], right: null, done: true }); }
  };
  const next = () => { if (i + 1 >= list.length) { setFin(true); return; } setI(x => x + 1); setSt(fresh()); };
  const again = () => { setList(buildVocab(items, modes, n)); setI(0); setOk(0); setFin(false); setSt(fresh()); };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && st.done && !fin) { e.preventDefault(); next(); }
      else if (e.key.toLowerCase() === 's' && cur && (cur.mode === 'meaning' || st.done)) speak(cur.v.word, cur.v.audio);
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });

  if (!cur) return <p className="g-left">Bài này cần ít nhất 2 từ vựng có nghĩa tiếng Việt.</p>;
  if (fin) return (
    <div className="g-card vc-fin">
      <h2>Cả lớp chọn đúng {ok} / {list.length} câu</h2>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button className="btn g-big" autoFocus onClick={again}>Chơi lại (xáo thứ tự)</button>
        <button className="g-tb" onClick={api.end}>Kết thúc</button>
      </div>
    </div>);
  const { v, q, mode } = cur;
  const showWord = mode === 'meaning' || st.done;
  return (
    <div className="g-card">
      <div className="g-mh">
        <span className="g-chip dim">Câu {i + 1} / {list.length}</span>
        <span className="g-chip">{mode === 'meaning' ? 'Từ → nghĩa' : 'Nghĩa → từ'}</span>
        <span className="g-chip alt">Đúng {ok}</span>
      </div>
      <div className="vc-word">
        {v.image && <img className="fc-img" src={v.image} alt="" />}
        {showWord ? <>
          <div className="fc-word">{v.word}</div>
          {(v.ipa || v.pos) && <div className="fc-ipa">{v.pos && <i>{v.pos} </i>}{v.ipa}</div>}
          <button className="g-tb" onClick={() => speak(v.word, v.audio)}>Nghe phát âm</button>
        </> : <div className="fc-mean">{v.meaning}</div>}
      </div>
      <QBody q={q} wrong={st.wrong} right={st.right} reveal={st.done} locked={st.done} onPick={pick} onFill={() => {}} />
      {st.done && <p className={'g-fb ' + (st.right != null ? 'good' : 'bad')}>{st.right != null ? 'Chính xác!' : `Chưa đúng. Đáp án: ${q.options![q.answer!]}`}</p>}
      {st.done && q.explanation && <p className="g-ex">{q.explanation}</p>}
      <div className="g-acts">{st.done && <button className="btn g-big" autoFocus onClick={next}>{i + 1 >= list.length ? 'Xem kết quả' : 'Câu tiếp theo'}</button>}</div>
      <p className="g-left">Bấm A–D hoặc phím 1–4 để chọn · S để nghe · Enter để sang câu mới</p>
    </div>
  );
}

/** Các đội lần lượt trả lời câu trắc nghiệm từ vựng (Ghép cặp: chọn từ theo nghĩa · Đoán từ: chọn cách viết đúng) */
export function TeamBoard({ items, api, modes }: { items: VItem[]; api: Api; modes: VMode[] }) {
  const { teams, turn } = api;
  const [list] = useState(() => buildVocab(items, modes, api.settings.count));
  const qs = list.map(x => x.q);
  const [i, setI] = useState(0);
  const [st, setSt] = useState<St>(fresh);
  const [team, setTeam] = useState(turn);
  const q = qs[i];
  const pic = list[i]?.mode !== 'meaning' ? list[i]?.v.image : '';
  const name = (t: number) => teams[t]?.name || '';

  const pick = (k: number) => {
    if (!q || st.done) return;
    api.mark(); setTeam(turn);
    if (k === q.answer) { api.award(turn, q.points); api.sound.ok(); api.confetti(60); setSt({ wrong: [], right: k, done: true }); }
    else { api.sound.no(); setSt({ wrong: [k], right: null, done: true }); }
  };
  const next = () => {
    if (i + 1 >= qs.length) { api.end(); return; }
    api.nextTurn(); setI(n => n + 1); setSt(fresh());
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Enter' && st.done) { e.preventDefault(); next(); } };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });
  if (!q) return <p className="g-left">Bài này cần ít nhất 2 từ vựng có nghĩa tiếng Việt.</p>;
  const t = st.done ? team : turn;
  return (
    <div className="g-card">
      <div className="g-mh">
        <span className="g-chip dim">Câu {i + 1} / {qs.length}</span>
        <span className="g-chip alt">{q.points} điểm</span>
        <span className="g-who" style={{ ['--tc' as string]: `var(--t${t})` }}>Lượt: {name(t)}</span>
      </div>
      {pic && <img className="vc-img" src={pic} alt="" />}
      <QBody q={q} wrong={st.wrong} right={st.right} reveal={st.done} locked={st.done} onPick={pick} onFill={() => {}} />
      {st.done && <p className={'g-fb ' + (st.right != null ? 'good' : 'bad')}>{st.right != null ? `Chính xác! +${q.points} điểm cho ${name(team)}` : `Chưa đúng. Đáp án: ${q.options![q.answer!]}`}</p>}
      {st.done && q.explanation && <p className="g-ex">{q.explanation}</p>}
      <div className="g-acts">{st.done && <button className="btn g-big" autoFocus onClick={next}>{i + 1 >= qs.length ? 'Xem kết quả' : 'Câu tiếp theo'}</button>}</div>
      <p className="g-left">Bấm A–D hoặc phím 1–4 để chọn · Enter để sang câu mới</p>
    </div>
  );
}
