'use client';
import { useEffect, useState } from 'react';
import { Timer, pickBalanced, type BoardProps, type QItem, type TemplateDef } from '../core';
import { QBody, catLabel, fillOk } from './common';

type St = { buzz: number | null; out: number[]; wrong: number[]; right: number | null; reveal: boolean; done: boolean; fb: { t: string; k: string } | null };
const fresh = (): St => ({ buzz: null, out: [], wrong: [], right: null, reveal: false, done: false, fb: null });

function Board({ items, api }: BoardProps) {
  const { teams, settings } = api;
  // Lấy đúng số câu giáo viên chọn, chia đều các mức điểm, xếp từ dễ đến khó
  const [qs] = useState(() => pickBalanced(items.filter((x): x is QItem => x.type === 'q' && x.kind === 'mcq'), settings.count));
  const [idx, setIdx] = useState(0);
  const [st, setSt] = useState<St>(fresh);
  const q = qs[idx];
  const patch = (p: Partial<St>) => setSt(s => ({ ...s, ...p }));

  const buzz = (t: number) => { if (st.done || st.out.includes(t)) return; api.setTurn(t); api.sound.open(); patch({ buzz: t, fb: null }); };
  const good = (k: number | null) => {
    const t = st.buzz!; api.award(t, q.points); api.sound.ok(); api.confetti(50); api.mark();
    patch({ right: k, reveal: k === null, done: true, fb: { t: `Chính xác! +${q.points} điểm cho ${teams[t].name}`, k: 'good' } });
  };
  const bad = (k: number | null, msg: string) => {
    api.sound.no(); const out = [...st.out, st.buzz!], wrong = k === null ? st.wrong : [...st.wrong, k];
    if (out.length >= teams.length) { api.mark(); patch({ out, wrong, buzz: null, reveal: true, done: true, fb: { t: 'Không đội nào trả lời đúng.', k: 'bad' } }); }
    else patch({ out, wrong, buzz: null, fb: { t: `${msg} Các đội còn lại giơ tay để trả lời.`, k: 'warn' } });
  };
  const pick = (k: number) => { if (st.buzz === null || st.done) return; if (k === q.answer) good(k); else bad(k, 'Sai rồi!'); };
  const fill = (s: string) => { if (st.buzz === null || st.done) return; if (fillOk(q, s)) good(null); else bad(null, `“${s}” chưa đúng.`); };
  const timeout = () => { if (st.done) return; api.sound.no(); api.mark(); patch({ buzz: null, reveal: true, done: true, fb: { t: 'Hết giờ!', k: 'bad' } }); };
  const next = () => { if (idx + 1 >= qs.length) { api.end(); return; } setIdx(i => i + 1); setSt(fresh()); };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'Enter' && st.done) { e.preventDefault(); next(); }
      // Phím F1..F4 hoặc Q W E R: đội giơ tay
      const t = 'qwer'.indexOf(e.key.toLowerCase());
      if (t >= 0 && t < teams.length && st.buzz === null && !st.done) { e.preventDefault(); buzz(t); }
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });
  if (!q) return <p className="g-left">Chưa có câu hỏi trắc nghiệm.</p>;
  return (
    <div className="g-card">
      <div className="g-mh">
        <span className="g-chip">{catLabel(q)}</span>
        <span className="g-chip alt">{q.points} điểm</span>
        <span className="g-chip dim">Câu {idx + 1} / {qs.length}</span>
        {st.buzz !== null && <span className="g-who" style={{ ['--tc' as string]: `var(--t${st.buzz})` }}>Trả lời: {teams[st.buzz].name}</span>}
      </div>
      <QBody q={q} wrong={st.wrong} right={st.right} reveal={st.reveal} locked={st.done || st.buzz === null} onPick={pick} onFill={fill} />
      <Timer sec={settings.time} runKey={idx} paused={st.done || st.buzz !== null} onEnd={timeout} />
      {st.fb && <p className={'g-fb ' + st.fb.k}>{st.fb.t}</p>}
      {st.done && q.explanation && <p className="g-ex">{q.explanation}</p>}
      <div className="g-acts">
        {!st.done && st.buzz === null && teams.map((t, i) => (
          <button key={i} className="btn g-big" disabled={st.out.includes(i)} style={{ background: `var(--t${i})`, boxShadow: 'none' }} onClick={() => buzz(i)}>
            {t.name} giơ tay <small style={{ opacity: .8 }}>({'QWER'[i]})</small></button>))}
        {!st.done && <button className="g-link" style={{ marginRight: 0 }} onClick={timeout}>Bỏ qua</button>}
        {st.done && <button className="btn g-big" autoFocus onClick={next}>{idx + 1 >= qs.length ? 'Xem kết quả' : 'Câu tiếp theo'}</button>}
      </div>
    </div>
  );
}

export const quiz: TemplateDef = {
  key: 'quiz', name: 'Quiz show', source: 'questions', kinds: ['mcq'], minItems: 10,
  teamsMin: 2, teamsMax: 4, usesTimer: true, defaultTime: 20, counts: true, Board,
  description: 'Câu trắc nghiệm A–D lần lượt, điểm tăng dần; đội giơ tay trước được trả lời.',
  rules: ['Mỗi câu có điểm tăng dần theo thứ tự.', 'Đội giơ tay trước được trả lời. Sai thì các đội còn lại được trả lời tiếp.', 'Đội nhiều điểm nhất khi hết câu hỏi thắng.'],
};
