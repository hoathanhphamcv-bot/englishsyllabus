'use client';
import { useEffect, useState } from 'react';
import { shuffle } from '@/lib/util';
import { Timer, type BoardProps, type QItem, type TemplateDef } from '../core';
import { QBody, catLabel, fillOk } from './common';

type Special = { k: string; t: string; d: (a: string, b: string) => string; good?: boolean };
const SPECIALS: Special[] = [
  { k: 'lucky', t: 'Lì xì may mắn', d: a => `${a} được cộng ngay 200 điểm!`, good: true },
  { k: 'double', t: 'Nhân đôi', d: a => `Câu hỏi tiếp theo của ${a} sẽ được nhân đôi số điểm.`, good: true },
  { k: 'steal', t: 'Cướp lì xì', d: (a, b) => `${a} lấy 150 điểm từ ${b}!`, good: true },
  { k: 'dud', t: 'Pháo xịt', d: a => `Ôi không! ${a} bị trừ 100 điểm.` },
  { k: 'extra', t: 'Thêm lượt', d: a => `${a} được chọn thêm một phong lì xì nữa!`, good: true },
  { k: 'gift', t: 'Mừng tuổi đội bạn', d: (a, b) => `${a} tặng 100 điểm cho ${b}. Thật hào phóng!` },
  { k: 'swap', t: 'Đổi vận', d: () => 'Hai đội đổi điểm số cho nhau!', good: true },
];
type Rec = { team: number; wrong: number[]; right: number | null };
type Tile = { q?: QItem; sp?: Special; open: boolean; r: string; w: number | null; rec?: Rec };
type Cur = { i: number; team: number; phase: 'main' | 'steal'; wrong: number[]; right: number | null; reveal: boolean; done: boolean; keep: boolean; fb: { t: string; k: string } | null; ex: boolean };

const MODES = { q: { q: 16, s: 2, x: 4 }, m: { q: 28, s: 3, x: 5 }, f: { q: 999, s: 99, x: 8 } };

function Board({ items, api }: BoardProps) {
  const { teams, turn, settings } = api;
  const [tiles, setTiles] = useState<Tile[]>(() => {
    const qs = items.filter((x): x is QItem => x.type === 'q');
    const m = MODES[settings.mode] || MODES.m;
    const pickQ = shuffle(qs.filter(q => q.kind !== 'speak')).slice(0, m.q);
    const pickS = shuffle(qs.filter(q => q.kind === 'speak')).slice(0, m.s);
    const ks = shuffle(SPECIALS); const sp = Array.from({ length: m.x }, (_, i) => ks[i % ks.length]);
    const qt: Tile[] = [...pickQ, ...pickS].map(q => ({ q, open: false, r: '', w: null }));
    return shuffle<Tile>(qt.concat(sp.map(s => ({ sp: s, open: false, r: '', w: null }))));
  });
  const [x2, setX2] = useState([false, false]);
  const [cur, setCur] = useState<Cur | null>(null);
  const [rev, setRev] = useState<number | null>(null);
  const tile = cur ? tiles[cur.i] : null;
  const name = (t: number) => teams[t]?.name || '';
  const other = (t: number) => (t + 1) % 2;
  const patch = (p: Partial<Cur>) => setCur(c => (c ? { ...c, ...p } : c));
  const result = (r: string, w: number | null) => setTiles(ts => ts.map((t, j) => (cur && j === cur.i ? { ...t, r, w } : t)));

  const open = (i: number) => {
    if (tiles[i].open || cur) return;
    api.sound.open();
    setTiles(ts => ts.map((t, j) => (j === i ? { ...t, open: true } : t)));
    setCur({ i, team: turn, phase: 'main', wrong: [], right: null, reveal: false, done: false, keep: false, fb: null, ex: false });
    if (tiles[i].sp) { api.sound.pop(); if (tiles[i].sp!.good) api.confetti(70); }
  };
  const finish = (p: Partial<Cur>) => {
    if (cur) { const rec: Rec = { team: cur.team, wrong: p.wrong ?? cur.wrong, right: p.right !== undefined ? p.right : cur.right }; setTiles(ts => ts.map((t, j) => (j === cur.i ? { ...t, rec } : t))); }
    patch({ ...p, done: true, ex: true }); setX2(v => v.map((b, t) => (cur && t === cur.team ? false : b))); api.mark(); };
  const pts = (q: QItem, c: Cur) => (c.phase === 'main' ? q.points * (x2[c.team] ? 2 : 1) : q.points / 2);
  const answering = (c: Cur) => (c.phase === 'main' ? c.team : other(c.team));

  const right = (k: number | null) => {
    if (!cur || !tile?.q) return; const q = tile.q, p = pts(q, cur), t = answering(cur);
    api.award(t, p); api.sound.ok(); api.confetti(60); result(`+${p}`, t);
    finish({ right: k, reveal: k === null, fb: { t: `Chính xác! +${p} điểm cho ${name(t)}`, k: 'good' } });
  };
  const wrongAns = (k: number | null, why = 'Sai rồi!') => {
    if (!cur || !tile?.q) return; api.sound.no();
    const wrong = k === null ? cur.wrong : [...cur.wrong, k];
    if (cur.phase === 'main') patch({ phase: 'steal', wrong, fb: { t: `${why} Cơ hội cướp điểm cho ${name(other(cur.team))}: +${tile.q.points / 2}`, k: 'warn' } });
    else { result('Không ai', null); finish({ wrong, reveal: true, fb: { t: 'Tiếc quá! Không đội nào trả lời đúng.', k: 'bad' } }); }
  };
  const pick = (k: number) => { if (!cur || cur.done || !tile?.q) return; if (k === tile.q.answer) right(k); else wrongAns(k); };
  const fill = (s: string) => { if (!cur || cur.done || !tile?.q) return; if (fillOk(tile.q, s)) right(null); else wrongAns(null, `“${s}” chưa đúng.`); };
  const timeout = () => {
    if (!cur || cur.done || !tile?.q) return;
    if (tile.q.kind === 'speak') { api.sound.no(); patch({ fb: { t: 'Hết giờ! Giáo viên chấm điểm nhé.', k: 'warn' } }); return; }
    wrongAns(null, 'Hết giờ!');
  };
  const judge = (ok: boolean) => {
    if (!cur || cur.done || !tile?.q) return; const p = tile.q.points * (x2[cur.team] ? 2 : 1);
    if (ok) { api.award(cur.team, p); api.sound.ok(); api.confetti(60); result(`+${p}`, cur.team); finish({ fb: { t: `Tuyệt vời! +${p} điểm cho ${name(cur.team)}`, k: 'good' } }); }
    else { api.sound.no(); result('Không ai', null); finish({ fb: { t: 'Chưa đạt. Lần sau cố gắng nhé!', k: 'bad' } }); }
  };
  const skip = () => { if (!cur || cur.done) return; result('Bỏ qua', null); finish({ reveal: true, fb: { t: 'Đã bỏ qua câu này.', k: 'warn' } }); };
  const takeSpecial = () => {
    if (!cur || !tile?.sp) return; const t = cur.team, o = other(t); let keep = false;
    switch (tile.sp.k) {
      case 'lucky': api.award(t, 200); break;
      case 'double': setX2(v => v.map((b, i) => (i === t ? true : b))); break;
      case 'steal': { const v = Math.min(150, teams[o].score); api.award(o, -v); api.award(t, v); break; }
      case 'dud': api.award(t, -100); break;
      case 'gift': api.award(o, 100); break;
      case 'swap': { const a = teams[0].score, b = teams[1].score; api.setScore(0, b); api.setScore(1, a); break; }
      case 'extra': keep = true; break;
    }
    setTiles(ts => ts.map((x, j) => (j === cur.i ? { ...x, r: tile.sp!.t, w: tile.sp!.k === 'gift' ? o : t, rec: { team: t, wrong: [], right: null } } : x)));
    api.mark(); close(keep);
  };
  const close = (keep = cur?.keep) => {
    if (!keep) api.nextTurn();
    setCur(null);
    if (tiles.every(t => t.open)) setTimeout(api.end, 500);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (rev != null && (e.key === 'Escape' || e.key === 'Enter')) { e.preventDefault(); setRev(null); return; }
      if (e.key === 'Enter' && cur?.done) { e.preventDefault(); close(); }
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });

  const left = tiles.filter(t => !t.open).length;
  const q = tile?.q;
  const teamNow = cur ? answering(cur) : turn;
  return <>
    <div className="lx-board">
      {tiles.map((t, i) => t.open
        ? <button key={i} className={'env open' + (t.w != null ? ' w' + t.w : '')} onClick={() => !cur && t.rec && setRev(i)} disabled={!t.rec}
            aria-label={`Xem lại phong bì số ${i + 1}`} title="Bấm để xem lại câu này"><span style={{ opacity: .6 }}>{i + 1}</span><span>{t.r}</span></button>
        : <button key={i} className="env" onClick={() => open(i)} aria-label={`Phong bì số ${i + 1}`}><span className="seal">{i + 1}</span></button>)}
    </div>
    <p className="g-left">Còn {left} / {tiles.length} phong lì xì · {name(turn)} chọn phong bì{left < tiles.length ? ' · Bấm phong bì đã mở để xem lại câu hỏi' : ''}</p>

    {rev != null && tiles[rev]?.rec && <Review n={rev + 1} t={tiles[rev]} name={name} onClose={() => setRev(null)} />}

    {cur && tile && <div className="g-ov"><div className="g-card" role="dialog" aria-modal="true">
      {tile.sp ? (
        <div className="lx-sp">
          <div className="lx-env"><span>Lộc</span></div>
          <span className="g-chip alt">Phong bì đặc biệt · {name(cur.team)}</span>
          <h2>{tile.sp.t}</h2>
          <p className="g-q" style={{ fontSize: 24 }}>{tile.sp.d(name(cur.team), name(other(cur.team)))}</p>
          <button className="btn g-big" autoFocus onClick={takeSpecial}>Nhận lộc</button>
        </div>
      ) : q && <>
        <div className="g-mh">
          <span className="g-chip">{catLabel(q)}</span>
          {q.no && <span className="g-chip dim">Câu {q.no} trong phiếu</span>}
          <span className="g-chip alt">{cur.phase === 'main' ? `${pts(q, cur)} điểm${x2[cur.team] ? ' · nhân đôi' : ''}` : `${q.points / 2} điểm (cướp)`}</span>
          <span className="g-who" style={{ ['--tc' as string]: `var(--t${teamNow})` }}>{cur.phase === 'main' ? 'Lượt: ' : 'Cướp điểm: '}{name(teamNow)}</span>
        </div>
        <QBody q={q} wrong={cur.wrong} right={cur.right} reveal={cur.reveal} locked={cur.done} onPick={pick} onFill={fill} />
        <Timer sec={q.kind === 'speak' ? Math.max(30, settings.time || 0) : cur.phase === 'main' ? settings.time : Math.max(8, Math.round(settings.time / 2))}
          runKey={`${cur.i}-${cur.phase}`} paused={cur.done} onEnd={timeout} />
        {cur.fb && <p className={'g-fb ' + cur.fb.k}>{cur.fb.t}</p>}
        {cur.ex && q.explanation && <p className="g-ex">{q.explanation}</p>}
        <div className="g-acts">
          {!cur.done && <button className="g-link" onClick={skip}>Bỏ qua câu này</button>}
          {q.kind === 'speak' && !cur.done && <><button className="btn good g-big" onClick={() => judge(true)}>Đạt</button><button className="btn ghost g-big" onClick={() => judge(false)}>Chưa đạt</button></>}
          {cur.done && <button className="btn g-big" autoFocus onClick={() => close()}>Tiếp tục</button>}
        </div>
      </>}
    </div></div>}
  </>;
}

/** Xem lại một phong bì đã mở: câu hỏi, đáp án đúng, đội đã chọn sai, giải thích. Không đổi điểm. */
function Review({ n, t, name, onClose }: { n: number; t: Tile; name: (i: number) => string; onClose: () => void }) {
  const r = t.rec!;
  const o = (r.team + 1) % 2;
  return <div className="g-ov" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="g-card" role="dialog" aria-modal="true" aria-label={`Xem lại phong bì số ${n}`}>
      <div className="g-mh">
        <span className="g-chip dim">Xem lại · Phong bì {n}</span>
        {t.q && <span className="g-chip">{catLabel(t.q)}</span>}
        {t.q?.no && <span className="g-chip dim">Câu {t.q.no} trong phiếu</span>}
        {t.q && <span className="g-chip alt">{t.q.points} điểm</span>}
        <span className="g-who" style={{ ['--tc' as string]: `var(--t${r.team})` }}>Lượt: {name(r.team)}</span>
      </div>
      {t.sp ? <>
        <h2>{t.sp.t}</h2>
        <p className="g-q" style={{ fontSize: 24 }}>{t.sp.d(name(r.team), name(o))}</p>
      </> : t.q && <>
        <QBody q={t.q} wrong={r.wrong} right={r.right} reveal locked onPick={() => {}} onFill={() => {}} />
        <p className={'g-fb ' + (t.w != null ? 'good' : 'warn')}>Kết quả: {t.w != null ? `${name(t.w)} ${t.r}` : t.r === 'Không ai' ? 'Không đội nào trả lời đúng' : t.r}</p>
        {t.q.explanation && <p className="g-ex">{t.q.explanation}</p>}
      </>}
      <div className="g-acts"><button className="btn g-big" autoFocus onClick={onClose}>Đóng</button></div>
    </div>
  </div>;
}

export const lixi: TemplateDef = {
  key: 'lixi', name: 'Săn Lì Xì', source: 'questions', kinds: ['mcq'], minItems: 12,
  teamsMin: 2, teamsMax: 2, usesTimer: true, defaultTime: 20, modes: true, theme: 'lixi', Board,
  description: 'Hai đội lần lượt mở phong lì xì, mỗi phong bì là một câu trắc nghiệm A–D hoặc một bất ngờ.',
  rules: ['Hai đội lần lượt chọn một phong lì xì. Mỗi phong bì là một câu trắc nghiệm A–D (100–300 điểm), có đồng hồ đếm ngược.', 'Trả lời đúng: nhận đủ điểm. Sai hoặc hết giờ: đội kia được cướp một nửa số điểm.', 'Phong bì đặc biệt: Lì xì may mắn, Nhân đôi, Cướp lì xì, Mừng tuổi đội bạn, Đổi vận, Pháo xịt, Thêm lượt.', 'Bấm phong bì đã mở để xem lại câu hỏi và đáp án.'],
};
