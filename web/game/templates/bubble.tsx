'use client';
import { useEffect, useRef, useState } from 'react';
import { Timer, pickBalanced, blankify, Passage, type BoardProps, type QItem, type TemplateDef } from '../core';
import { LET, catLabel } from './common';

/* Bắn bóng: câu hỏi ở trên, 4 quả bóng A–D trôi trong sân. Đội đang tới lượt bấm vào một quả bóng
   (hoặc phím A–D) để khẩu pháo bắn. Trúng đáp án đúng: nhận điểm. Sai: bóng vỡ, đội sau được bắn tiếp. */

type Ball = { k: number; x: number; y: number; vx: number; vy: number; r: number };
type Shot = { x: number; y: number; vx: number; vy: number; k: number };
type St = { out: number[]; popped: number[]; right: number | null; done: boolean; fb: { t: string; k: string } | null };
const fresh = (): St => ({ out: [], popped: [], right: null, done: false, fb: null });
const COLORS = ['var(--t0)', 'var(--t1)', 'var(--t2)', 'var(--t3)'];

function Board({ items, api }: BoardProps) {
  const { teams, settings } = api;
  const [qs] = useState(() => pickBalanced(items.filter((x): x is QItem => x.type === 'q' && x.kind === 'mcq' && !!x.options && x.answer != null), settings.count));
  const [idx, setIdx] = useState(0);
  const [st, setSt] = useState<St>(fresh);
  const [angle, setAngle] = useState(0);
  const [rad, setRad] = useState(60);
  const q = qs[idx];
  const arena = useRef<HTMLDivElement>(null);
  const balls = useRef<Ball[]>([]);
  const shot = useRef<Shot | null>(null);
  const els = useRef<Record<number, HTMLButtonElement | null>>({});
  const shotEl = useRef<HTMLDivElement>(null);
  const stRef = useRef(st); stRef.current = st;
  const still = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const team = teams.length ? api.turn : -1;

  // Đặt 4 quả bóng cho câu mới
  useEffect(() => {
    const a = arena.current; if (!a || !q?.options) return;
    const W = a.clientWidth, H = a.clientHeight;
    const n = q.options.length, longest = Math.max(...q.options.map(o => o.length));
    const r = Math.max(52, Math.min(W / (n * 2.6), 96, 40 + longest * 2.2));
    setRad(r);
    balls.current = q.options.map((_, k) => ({ k, r, x: (W / (n + 1)) * (k + 1), y: H * 0.32 + (k % 2 ? r * 0.6 : -r * 0.2), vx: (Math.random() - 0.5) * 1.1, vy: (Math.random() - 0.5) * 0.8 }));
    shot.current = null;
  }, [idx, q]);

  // Vòng lặp: bóng trôi, đạn bay, va chạm
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const a = arena.current; if (!a) { raf = requestAnimationFrame(step); return; }
      const W = a.clientWidth, H = a.clientHeight, s = stRef.current, live = balls.current.filter(b => !s.popped.includes(b.k));
      if (!still && !s.done) for (const b of live) {
        b.x += b.vx; b.y += b.vy;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); } if (b.y > H * 0.62 - b.r) { b.y = H * 0.62 - b.r; b.vy = -Math.abs(b.vy); }
      }
      // Bóng đẩy nhau ra để không chồng chữ
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
        const A = live[i], B = live[j], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, min = A.r + B.r + 6;
        if (d < min) { const p = (min - d) / 2, nx = dx / d, ny = dy / d; A.x -= nx * p; A.y -= ny * p; B.x += nx * p; B.y += ny * p; [A.vx, B.vx] = [B.vx, A.vx]; [A.vy, B.vy] = [B.vy, A.vy]; }
      }
      for (const b of balls.current) { const el = els.current[b.k]; if (el) el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`; }
      const sh = shot.current;
      if (sh) {
        sh.x += sh.vx; sh.y += sh.vy;
        if (shotEl.current) shotEl.current.style.transform = `translate(${sh.x - 12}px, ${sh.y - 12}px)`;
        const hit = live.find(b => Math.hypot(b.x - sh.x, b.y - sh.y) < b.r + 10);
        if (hit) { shot.current = null; landRef.current(hit.k); }
        else if (sh.y < -30 || sh.x < -30 || sh.x > W + 30) { shot.current = null; landRef.current(sh.k); }
      }
      if (shotEl.current) shotEl.current.style.visibility = shot.current ? 'visible' : 'hidden';
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  const fire = (k: number) => {
    const s = stRef.current; if (s.done || shot.current || s.popped.includes(k) || (team >= 0 && s.out.includes(team))) return;
    const a = arena.current, b = balls.current.find(x => x.k === k); if (!a || !b) return;
    const ox = a.clientWidth / 2, oy = a.clientHeight - 34, dx = b.x - ox, dy = b.y - oy, d = Math.hypot(dx, dy) || 1, sp = still ? d : Math.max(14, d / 22);
    setAngle(Math.atan2(dx, -dy) * 180 / Math.PI);
    api.sound.tick();
    shot.current = { x: ox, y: oy, vx: (dx / d) * sp, vy: (dy / d) * sp, k };
  };
  const land = (k: number) => {
    const s = stRef.current; if (s.done || !q) return;
    if (k === q.answer) {
      if (team >= 0) api.award(team, q.points);
      api.sound.ok(); api.confetti(70); api.mark();
      setSt({ ...s, popped: [...s.popped, k], right: k, done: true, fb: { t: `Trúng rồi! ${LET[k]}. ${q.options![k]}${team >= 0 ? ` · +${q.points} điểm cho ${teams[team].name}` : ''}`, k: 'good' } });
      return;
    }
    api.sound.no();
    const out = team >= 0 ? [...s.out, team] : s.out, popped = [...s.popped, k];
    const left = teams.length ? teams.map((_, i) => i).filter(i => !out.includes(i)) : [0];
    if (!left.length || popped.length >= (q.options!.length - 1)) {
      api.mark(); setSt({ ...s, out, popped, done: true, fb: { t: `Chưa trúng. Đáp án: ${LET[q.answer!]}. ${q.options![q.answer!]}`, k: 'bad' } });
      return;
    }
    if (teams.length) { const nx = left.find(i => i > team) ?? left[0]; api.setTurn(nx); }
    setSt({ ...s, out, popped, fb: { t: `Bóng ${LET[k]} sai${teams.length ? ` · ${teams[left.find(i => i > team) ?? left[0]].name} được bắn tiếp` : ''}.`, k: 'warn' } });
  };
  const landRef = useRef(land); landRef.current = land;
  const timeout = () => { const s = stRef.current; if (s.done || !q) return; api.sound.no(); api.mark(); setSt({ ...s, done: true, fb: { t: `Hết giờ! Đáp án: ${LET[q.answer!]}. ${q.options![q.answer!]}`, k: 'bad' } }); };
  const next = () => { if (idx + 1 >= qs.length) { api.end(); return; } setIdx(i => i + 1); setSt(fresh()); setAngle(0); if (teams.length) api.nextTurn(); };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'Enter' && stRef.current.done) { e.preventDefault(); next(); return; }
      const k = 'abcd'.indexOf(e.key.toLowerCase()); const k2 = '1234'.indexOf(e.key);
      const kk = k >= 0 ? k : k2; if (kk >= 0 && q?.options && kk < q.options.length) { e.preventDefault(); fire(kk); }
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });
  const aim = (e: React.PointerEvent) => {
    const a = arena.current; if (!a || shot.current) return; const r = a.getBoundingClientRect();
    setAngle(Math.max(-80, Math.min(80, Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - (r.height - 34))) * 180 / Math.PI)));
  };

  if (!q) return <p className="g-left">Bài chưa có câu trắc nghiệm A–D để bắn bóng.</p>;
  return (
    <div className="g-card bb">
      <div className="g-mh">
        <span className="g-chip">{catLabel(q)}</span>
        <span className="g-chip alt">{q.points} điểm</span>
        <span className="g-chip dim">Câu {idx + 1} / {qs.length}</span>
        {team >= 0 && !st.done && <span className="g-who" style={{ ['--tc' as string]: `var(--t${team})` }}>Lượt bắn: {teams[team].name}</span>}
      </div>
      {q.passage && <Passage q={q} />}
      <p className="g-q bb-q">{q.prompt ? blankify(q.prompt) : `Chọn đáp án đúng cho chỗ trống${q.no ? ` (${q.no})` : ''}`}</p>
      <div className="bb-arena" ref={arena} onPointerMove={aim}>
        {q.options!.map((o, k) => {
          const pop = st.popped.includes(k), ok = st.right === k, ans = st.done && q.answer === k && st.right === null;
          return <button key={`${idx}-${k}`} ref={el => { els.current[k] = el; }} type="button"
            className={'bb-ball' + (pop ? (ok ? ' ok' : ' no') : '') + (ans ? ' ans' : '')} style={{ ['--bc' as string]: COLORS[k % 4], width: rad * 2, height: rad * 2 }}
            disabled={pop || st.done} onClick={() => fire(k)} aria-label={`Bắn bóng ${LET[k]}: ${o}`}>
            <b>{LET[k]}</b><span>{o}</span></button>;
        })}
        <div ref={shotEl} className="bb-shot" style={{ visibility: 'hidden' }} aria-hidden="true" />
        <div className="bb-cannon" style={{ transform: `translateX(-50%) rotate(${angle}deg)`, ['--cc' as string]: team >= 0 ? `var(--t${team})` : 'var(--accent)' }} aria-hidden="true"><i /></div>
      </div>
      <Timer sec={settings.time} runKey={idx} paused={st.done} onEnd={timeout} />
      {st.fb && <p className={'g-fb ' + st.fb.k}>{st.fb.t}</p>}
      {st.done && q.explanation && <p className="g-ex">{q.explanation}</p>}
      <div className="g-acts">
        {!st.done && <span className="muted">Bấm vào quả bóng (hoặc phím A–D) để bắn</span>}
        {!st.done && <button className="g-link" style={{ marginRight: 0 }} onClick={timeout}>Bỏ qua</button>}
        {st.done && <button className="btn g-big" autoFocus onClick={next}>{idx + 1 >= qs.length ? 'Xem kết quả' : 'Câu tiếp theo'}</button>}
      </div>
    </div>
  );
}

export const bubble: TemplateDef = {
  key: 'bubble', name: 'Bắn bóng', source: 'questions', kinds: ['mcq'], minItems: 5,
  teamsMin: 2, teamsMax: 4, usesTimer: true, defaultTime: 30, counts: true, Board,
  description: 'Câu trắc nghiệm A–D: bốn quả bóng trôi trong sân, đội tới lượt bắn vào quả bóng có đáp án đúng.',
  rules: ['Mỗi câu hiện 4 quả bóng A–D trôi trong sân. Đội tới lượt bấm vào một quả (hoặc phím A–D) để bắn.', 'Trúng đáp án đúng: nhận điểm của câu (100–300). Bắn sai: bóng vỡ, đội tiếp theo được bắn.', 'Hết giờ hoặc tất cả các đội bắn sai: hiện đáp án, sang câu sau.', 'Hết câu hỏi: đội nhiều điểm nhất thắng.'],
};
