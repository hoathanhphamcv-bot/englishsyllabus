'use client';
import { useEffect, useState } from 'react';
import { shuffle } from '@/lib/util';
import { Timer, pickBalanced, type BoardProps, type QItem, type TemplateDef } from '../core';
import { QBody, catLabel, fillOk } from './common';

type Seg = { label: string; pts?: number; k?: 'x2' | 'lose' | 'extra' | 'steal' };
const SEGS: Seg[] = [
  { label: '100', pts: 100 }, { label: 'Nhân đôi', k: 'x2' }, { label: '200', pts: 200 }, { label: 'Mất lượt', k: 'lose' }, { label: '300', pts: 300 },
  { label: '100', pts: 100 }, { label: 'Thêm lượt', k: 'extra' }, { label: '200', pts: 200 }, { label: 'Cướp 100', k: 'steal' }, { label: '500', pts: 500 },
];
const COLORS = ['#d4202a', '#f7c948', '#0b7a62', '#2457c5', '#d14a06'];
const SEG = 360 / SEGS.length;

function Disc({ rot }: { rot: number }) {
  const r = 200, c = 210;
  const pt = (a: number, rr = r) => [c + rr * Math.sin((a * Math.PI) / 180), c - rr * Math.cos((a * Math.PI) / 180)];
  return (
    <svg viewBox="0 0 420 420" style={{ transform: `rotate(${rot}deg)` }} aria-hidden="true">
      {SEGS.map((s, i) => {
        const [x1, y1] = pt(i * SEG), [x2, y2] = pt((i + 1) * SEG), [tx, ty] = pt(i * SEG + SEG / 2, 130);
        return <g key={i}>
          <path d={`M${c} ${c}L${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}Z`} fill={s.k ? '#24090c' : COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="3" />
          <text x={tx} y={ty} fill={!s.k && COLORS[i % COLORS.length] === '#f7c948' ? '#5a0a10' : '#fff'} fontSize={s.k ? 17 : 26} fontWeight="800" fontFamily="Baloo 2, sans-serif" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${i * SEG + SEG / 2} ${tx} ${ty})`}>{s.label}</text>
        </g>;
      })}
      <circle cx={c} cy={c} r="30" fill="#f7c948" stroke="#fff" strokeWidth="4" />
    </svg>
  );
}

type Ask = { q: QItem; pts: number; wrong: number[]; right: number | null; reveal: boolean; done: boolean; fb: { t: string; k: string } | null };

function Board({ items, api }: BoardProps) {
  const { teams, turn, settings } = api;
  const [pool, setPool] = useState(() => shuffle(pickBalanced(items.filter((x): x is QItem => x.type === 'q' && x.kind === 'mcq'), settings.count)));
  const [rot, setRot] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [seg, setSeg] = useState<Seg | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [fb, setFb] = useState('');
  const name = (t: number) => teams[t]?.name || '';

  const spin = () => {
    if (spinning || ask) return;
    if (!pool.length) { api.end(); return; }
    const target = Math.floor(Math.random() * SEGS.length);
    const want = (360 - (target * SEG + SEG / 2)) % 360;
    const delta = ((want - (rot % 360)) + 360) % 360;
    setRot(rot + 360 * 5 + delta); setSpinning(true); setSeg(null); setFb(''); api.sound.spin();
    setTimeout(() => { setSpinning(false); land(SEGS[target]); }, 4100);
  };
  const land = (s: Seg) => {
    setSeg(s);
    if (s.k === 'lose') { api.sound.no(); setFb(`${name(turn)} mất lượt. Đến lượt ${name((turn + 1) % teams.length)}.`); api.nextTurn(); return; }
    if (s.k === 'extra') { api.sound.pop(); setFb(`${name(turn)} được quay thêm một lần!`); return; }
    if (s.k === 'steal') {
      const others = teams.map((t, i) => ({ i, s: t.score })).filter(x => x.i !== turn).sort((a, b) => b.s - a.s);
      const v = Math.min(100, others[0]?.s || 0); if (v) { api.award(others[0].i, -v); api.award(turn, v); }
      api.sound.pop(); setFb(v ? `${name(turn)} cướp ${v} điểm của ${name(others[0].i)}!` : 'Chưa có điểm để cướp.'); api.nextTurn(); return;
    }
    const pts = s.k === 'x2' ? 400 : s.pts!;
    const [q, ...rest] = pool; setPool(rest);
    setAsk({ q, pts, wrong: [], right: null, reveal: false, done: false, fb: null });
  };
  const done = (p: Partial<Ask>) => { setAsk(a => (a ? { ...a, ...p, done: true } : a)); api.mark(); };
  const ok = (k: number | null) => { if (!ask) return; api.award(turn, ask.pts); api.sound.ok(); api.confetti(50); done({ right: k, reveal: k === null, fb: { t: `Chính xác! +${ask.pts} điểm cho ${name(turn)}`, k: 'good' } }); };
  const no = (k: number | null, t = 'Chưa đúng!') => { if (!ask) return; api.sound.no(); done({ wrong: k === null ? ask.wrong : [...ask.wrong, k], reveal: true, fb: { t, k: 'bad' } }); };
  const pick = (k: number) => { if (!ask || ask.done) return; if (k === ask.q.answer) ok(k); else no(k); };
  const fill = (s: string) => { if (!ask || ask.done) return; if (fillOk(ask.q, s)) ok(null); else no(null, `“${s}” chưa đúng.`); };
  const close = () => { setAsk(null); setSeg(null); api.nextTurn(); if (!pool.length) setTimeout(api.end, 400); };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'Enter' && ask?.done) { e.preventDefault(); close(); }
      else if (e.key === ' ' && !ask) { e.preventDefault(); spin(); }
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });

  return <>
    <div className="wh">
      <div className="wh-disc"><div className="wh-pin" /><Disc rot={rot} /></div>
      <div className="wh-side">
        <div className="wh-res" aria-live="polite">{spinning ? 'Đang quay…' : seg ? seg.label : `${name(turn)} quay nào!`}</div>
        {fb && <p className="g-fb warn" style={{ margin: 0 }}>{fb}</p>}
        <button className="btn g-big" onClick={spin} disabled={spinning || !!ask}>Quay (phím cách)</button>
        <p className="muted">Còn {pool.length} câu hỏi</p>
      </div>
    </div>
    {ask && <div className="g-ov"><div className="g-card" role="dialog" aria-modal="true">
      <div className="g-mh">
        <span className="g-chip">{catLabel(ask.q)}</span><span className="g-chip alt">{ask.pts} điểm</span>
        <span className="g-who" style={{ ['--tc' as string]: `var(--t${turn})` }}>Lượt: {name(turn)}</span>
      </div>
      <QBody q={ask.q} wrong={ask.wrong} right={ask.right} reveal={ask.reveal} locked={ask.done} onPick={pick} onFill={fill} />
      <Timer sec={ask.q.kind === 'speak' ? Math.max(30, settings.time) : settings.time} runKey={ask.q.id} paused={ask.done}
        onEnd={() => (ask.q.kind === 'speak' ? setAsk(a => (a ? { ...a, fb: { t: 'Hết giờ! Giáo viên chấm điểm nhé.', k: 'warn' } } : a)) : no(null, 'Hết giờ!'))} />
      {ask.fb && <p className={'g-fb ' + ask.fb.k}>{ask.fb.t}</p>}
      {ask.done && ask.q.explanation && <p className="g-ex">{ask.q.explanation}</p>}
      <div className="g-acts">
        {ask.q.kind === 'speak' && !ask.done && <><button className="btn good g-big" onClick={() => ok(null)}>Đạt</button><button className="btn ghost g-big" onClick={() => no(null, 'Chưa đạt.')}>Chưa đạt</button></>}
        {ask.done && <button className="btn g-big" autoFocus onClick={close}>Tiếp tục</button>}
      </div>
    </div></div>}
  </>;
}

export const wheel: TemplateDef = {
  key: 'wheel', name: 'Vòng quay', source: 'questions', kinds: ['mcq'], minItems: 8,
  teamsMin: 2, teamsMax: 4, usesTimer: true, defaultTime: 20, counts: true, Board,
  description: 'Quay vòng để ra ô điểm hoặc ô đặc biệt, rồi trả lời một câu trắc nghiệm A–D ngẫu nhiên.',
  rules: ['Đội đến lượt bấm Quay. Ô điểm: trả lời đúng thì nhận số điểm đó.', 'Ô đặc biệt: Nhân đôi, Mất lượt, Thêm lượt, Cướp 100 điểm.', 'Hết câu hỏi hoặc bấm Kết thúc: đội nhiều điểm nhất thắng.'],
};
