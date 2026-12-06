'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { shuffle } from '@/lib/util';
import { speak, type BoardProps, type TemplateDef, type VItem } from '../core';

/* Ô chữ: tự xếp lưới từ từ vựng của bài. Gợi ý = nghĩa tiếng Việt (+ ảnh, loại từ).
   Các đội lần lượt chọn một ô gợi ý và gõ từ tiếng Anh. */

export type Dir = 'a' | 'd';
export type Placed = { key: string; v: VItem; r: number; c: number; dir: Dir; no: number };
export type Layout = { placed: Placed[]; rows: number; cols: number };

/** Chỉ giữ chữ cái A–Z: "table manners" → TABLEMANNERS */
export const toKey = (w: string) => w.toUpperCase().replace(/[^A-Z]/g, '');

/** Xếp các từ thành ô chữ: thử nhiều thứ tự, chọn cách xếp được nhiều từ nhất rồi gọn nhất */
export function buildLayout(items: VItem[], max = 12, tries = 140): Layout {
  const pool = items.map(v => ({ key: toKey(v.word), v })).filter(x => x.key.length >= 2 && x.key.length <= 14);
  const seen = new Set<string>(); const uniq = pool.filter(x => (seen.has(x.key) ? false : (seen.add(x.key), true)));
  let best: { placed: Omit<Placed, 'no'>[]; area: number } | null = null;
  for (let t = 0; t < tries; t++) {
    const order = t === 0 ? [...uniq].sort((a, b) => b.key.length - a.key.length) : shuffle(uniq).map(x => ({ x, w: x.key.length + Math.random() * 5 })).sort((a, b) => b.w - a.w).map(o => o.x);
    const res = attempt(order.slice(0, Math.max(max * 2, max)), max);
    if (!res.length) continue;
    const bd = bounds(res), w = bd.c1 - bd.c0 + 1, h = bd.r1 - bd.r0 + 1, area = bd.area * (1 + 0.35 * (Math.max(w / h, h / w) - 1));
    if (!best || res.length > best.placed.length || (res.length === best.placed.length && area < best.area)) best = { placed: res, area };
    if (best.placed.length >= Math.min(max, uniq.length) && t > 60) break;
  }
  if (!best) return { placed: [], rows: 0, cols: 0 };
  const b = bounds(best.placed);
  const shifted = best.placed.map(p => ({ ...p, r: p.r - b.r0, c: p.c - b.c0 }));
  // Đánh số theo thứ tự đọc: trên xuống, trái sang
  const starts = [...new Set(shifted.map(p => `${p.r},${p.c}`))].sort((x, y) => { const [r1, c1] = x.split(',').map(Number), [r2, c2] = y.split(',').map(Number); return r1 - r2 || c1 - c2; });
  const placed = shifted.map(p => ({ ...p, no: starts.indexOf(`${p.r},${p.c}`) + 1 }));
  return { placed, rows: b.r1 - b.r0 + 1, cols: b.c1 - b.c0 + 1 };
}

function bounds(ps: Omit<Placed, 'no'>[]) {
  let r0 = Infinity, c0 = Infinity, r1 = -Infinity, c1 = -Infinity;
  for (const p of ps) { const n = p.key.length - 1; r0 = Math.min(r0, p.r); c0 = Math.min(c0, p.c); r1 = Math.max(r1, p.r + (p.dir === 'd' ? n : 0)); c1 = Math.max(c1, p.c + (p.dir === 'a' ? n : 0)); }
  return { r0, c0, r1, c1, area: (r1 - r0 + 1) * (c1 - c0 + 1) };
}

function attempt(words: { key: string; v: VItem }[], max: number) {
  const grid = new Map<string, string>(); const out: Omit<Placed, 'no'>[] = [];
  const at = (r: number, c: number) => grid.get(`${r},${c}`);
  const fits = (w: string, r: number, c: number, dir: Dir) => {
    const dr = dir === 'd' ? 1 : 0, dc = dir === 'a' ? 1 : 0; let hits = 0;
    if (at(r - dr, c - dc) || at(r + dr * w.length, c + dc * w.length)) return -1;
    for (let i = 0; i < w.length; i++) {
      const rr = r + dr * i, cc = c + dc * i, cur = at(rr, cc);
      if (cur) { if (cur !== w[i]) return -1; hits++; continue; }
      // Ô trống: hai bên (vuông góc) phải trống để không dính từ khác
      if (at(rr + dc, cc + dr) || at(rr - dc, cc - dr)) return -1;
    }
    return hits;
  };
  const put = (x: { key: string; v: VItem }, r: number, c: number, dir: Dir) => {
    for (let i = 0; i < x.key.length; i++) grid.set(`${r + (dir === 'd' ? i : 0)},${c + (dir === 'a' ? i : 0)}`, x.key[i]);
    out.push({ key: x.key, v: x.v, r, c, dir });
  };
  for (const x of words) {
    if (out.length >= max) break;
    if (!out.length) { put(x, 0, 0, 'a'); continue; }
    let bestPos: { r: number; c: number; dir: Dir; s: number } | null = null;
    for (const p of out) for (let i = 0; i < p.key.length; i++) for (let j = 0; j < x.key.length; j++) {
      if (p.key[i] !== x.key[j]) continue;
      const dir: Dir = p.dir === 'a' ? 'd' : 'a';
      const pr = p.r + (p.dir === 'd' ? i : 0), pc = p.c + (p.dir === 'a' ? i : 0);
      const r = dir === 'd' ? pr - j : pr, c = dir === 'a' ? pc - j : pc;
      const h = fits(x.key, r, c, dir); if (h <= 0) continue;
      const bd = bounds([...out, { key: x.key, v: x.v, r, c, dir }]), s = h * 1000 - bd.area;
      if (!bestPos || s > bestPos.s) bestPos = { r, c, dir, s };
    }
    if (bestPos) put(x, bestPos.r, bestPos.c, bestPos.dir);
  }
  return out;
}

type St = { sel: number; solved: Record<number, number | 'shown'>; hints: Record<number, number>; fb: { t: string; k: string } | null };

function Board({ items, api }: BoardProps) {
  const { teams, settings } = api;
  const vocab = useMemo(() => items.filter((x): x is VItem => x.type === 'v' && !!x.meaning && !!x.word), [items]);
  const [lay] = useState(() => buildLayout(vocab, 12));
  const [st, setSt] = useState<St>({ sel: 0, solved: {}, hints: {}, fb: null });
  const [text, setText] = useState('');
  const inp = useRef<HTMLInputElement>(null);
  const P = lay.placed;
  const cur = P[st.sel];
  const done = (i: number) => st.solved[i] !== undefined;
  const left = P.filter((_, i) => !done(i)).length;

  useEffect(() => { inp.current?.focus(); }, [st.sel]);
  useEffect(() => { if (P.length && !left) { const t = setTimeout(() => api.end(), 1800); return () => clearTimeout(t); } }, [left, P.length, api]);

  if (!P.length) return <p className="g-left">Bài chưa đủ từ vựng (chỉ chữ cái, 2–14 chữ) để xếp ô chữ.</p>;

  // Chữ hiện trên lưới: từ đã giải + chữ gợi ý
  const letters = new Map<string, { ch: string; team?: number }>();
  const nums = new Map<string, number>();
  const cells = new Set<string>();
  P.forEach((p, i) => {
    nums.set(`${p.r},${p.c}`, p.no);
    for (let k = 0; k < p.key.length; k++) {
      const id = `${p.r + (p.dir === 'd' ? k : 0)},${p.c + (p.dir === 'a' ? k : 0)}`; cells.add(id);
      const s = st.solved[i];
      if (s !== undefined) letters.set(id, { ch: p.key[k], team: typeof s === 'number' ? s : undefined });
      else if (k < (st.hints[i] || 0) && !letters.has(id)) letters.set(id, { ch: p.key[k] });
    }
  });
  const inSel = (id: string) => { if (!cur) return false; const [r, c] = id.split(',').map(Number); const k = cur.dir === 'a' ? c - cur.c : r - cur.r; return (cur.dir === 'a' ? r === cur.r : c === cur.c) && k >= 0 && k < cur.key.length; };
  const pts = (i: number) => Math.max(50, 100 - (st.hints[i] || 0) * 25);

  const pick = (i: number) => { setSt(s => ({ ...s, sel: i, fb: null })); setText(''); };
  const nextOpen = (from: number, solved: St['solved']) => { for (let k = 1; k <= P.length; k++) { const j = (from + k) % P.length; if (solved[j] === undefined) return j; } return from; };
  const answer = (e: React.FormEvent) => {
    e.preventDefault(); if (!cur || done(st.sel) || !text.trim()) return;
    const team = teams.length ? api.turn : -1;
    if (toKey(text) === cur.key) {
      if (team >= 0) api.award(team, pts(st.sel));
      api.sound.ok(); api.confetti(40); api.mark(); speak(cur.v.word, cur.v.audio);
      const solved = { ...st.solved, [st.sel]: team >= 0 ? team : 'shown' as const };
      setSt({ ...st, solved, sel: nextOpen(st.sel, solved), fb: { t: `Chính xác: ${cur.v.word}${team >= 0 ? ` · +${pts(st.sel)} điểm cho ${teams[team].name}` : ''}`, k: 'good' } });
    } else {
      api.sound.no();
      setSt({ ...st, fb: { t: `“${text.trim()}” chưa đúng${team >= 0 ? ` · đến lượt ${teams[(team + 1) % teams.length].name}` : ''}.`, k: 'bad' } });
    }
    if (team >= 0) api.nextTurn();
    setText('');
  };
  const hint = () => { if (!cur || done(st.sel)) return; const h = Math.min((st.hints[st.sel] || 0) + 1, cur.key.length - 1); setSt({ ...st, hints: { ...st.hints, [st.sel]: h }, fb: { t: `Mở 1 chữ · câu này còn ${Math.max(50, 100 - h * 25)} điểm.`, k: 'warn' } }); api.sound.open(); };
  const reveal = () => { if (!cur || done(st.sel)) return; api.mark(); const solved = { ...st.solved, [st.sel]: 'shown' as const }; setSt({ ...st, solved, sel: nextOpen(st.sel, solved), fb: { t: `Đáp án: ${cur.v.word}`, k: 'warn' } }); };

  const size = 'var(--cw-s)';
  const clue = (i: number) => {
    const p = P[i], v = p.v, words = v.word.trim().split(/\s+/).length;
    return <li key={i}><button type="button" className={'cw-clue' + (i === st.sel ? ' on' : '') + (done(i) ? ' done' : '')} onClick={() => pick(i)}>
      <b>{p.no}</b><span>{v.meaning}{v.pos ? <em> ({v.pos})</em> : null}{words > 1 ? <em> · {words} từ</em> : null}<small> · {p.key.length} chữ</small></span>
      {done(i) && <i>{v.word}</i>}
    </button></li>;
  };
  const across = P.map((p, i) => ({ p, i })).filter(x => x.p.dir === 'a').sort((a, b) => a.p.no - b.p.no);
  const down = P.map((p, i) => ({ p, i })).filter(x => x.p.dir === 'd').sort((a, b) => a.p.no - b.p.no);

  return (
    <div className="cw">
      <div className="cw-left">
        <div className="cw-grid" style={{ ['--cw-cols' as string]: lay.cols, ['--cw-rows' as string]: lay.rows, gridTemplateColumns: `repeat(${lay.cols}, ${size})`, gridAutoRows: size }} role="grid" aria-label="Ô chữ">
          {Array.from({ length: lay.rows * lay.cols }, (_, n) => {
            const r = Math.floor(n / lay.cols), c = n % lay.cols, id = `${r},${c}`;
            if (!cells.has(id)) return <span key={id} className="cw-x" />;
            const l = letters.get(id), no = nums.get(id);
            return <button type="button" key={id} className={'cw-c' + (inSel(id) ? ' sel' : '') + (l ? ' fill' : '')}
              style={l?.team !== undefined ? { ['--tc' as string]: `var(--t${l.team})` } : undefined}
              onClick={() => { const i = P.findIndex(p => { const k = p.dir === 'a' ? c - p.c : r - p.r; return (p.dir === 'a' ? r === p.r : c === p.c) && k >= 0 && k < p.key.length && !done(P.indexOf(p)); }); if (i >= 0) pick(i); }}>
              {no && <small>{no}</small>}{l?.ch || ''}</button>;
          })}
        </div>
        {cur && <form className="cw-answer" onSubmit={answer}>
          <div className="cw-now">
            <span className="g-chip">{cur.no} {cur.dir === 'a' ? 'Ngang' : 'Dọc'}</span>
            {cur.v.image && <img src={cur.v.image} alt="" />}
            {!cur.v.image && cur.v.emoji && <span className="cw-emoji" aria-hidden="true">{cur.v.emoji}</span>}
            <b>{cur.v.meaning}</b>
          </div>
          {!done(st.sel) ? <div className="row">
            <input ref={inp} className="g-input" value={text} onChange={e => setText(e.target.value)} placeholder={`${teams.length ? teams[api.turn].name + ' gõ' : 'Gõ'} từ tiếng Anh (${cur.key.length} chữ)…`} autoComplete="off" autoCapitalize="none" spellCheck={false} />
            <button className="btn g-big" disabled={!text.trim()}>Trả lời</button>
            <button type="button" className="g-tb" onClick={hint} disabled={(st.hints[st.sel] || 0) >= cur.key.length - 1}>Mở 1 chữ</button>
            <button type="button" className="g-link" onClick={reveal}>Hiện đáp án</button>
          </div> : <p className="g-fb good" style={{ margin: 0 }}>Đã giải: {cur.v.word} <button type="button" className="g-tb" onClick={() => speak(cur.v.word, cur.v.audio)}>🔊 Nghe</button></p>}
          {st.fb && <p className={'g-fb ' + st.fb.k}>{st.fb.t}</p>}
        </form>}
      </div>
      <div className="cw-clues">
        <h3>Hàng ngang</h3><ol>{across.map(x => clue(x.i))}</ol>
        <h3>Hàng dọc</h3><ol>{down.map(x => clue(x.i))}</ol>
        <p className="muted small">Còn {left} / {P.length} từ</p>
      </div>
    </div>
  );
}

export const crossword: TemplateDef = {
  key: 'crossword', name: 'Ô chữ', source: 'vocab', minItems: 5, teamsMin: 2, teamsMax: 4, usesTimer: false, Board,
  description: 'Ô chữ tự xếp từ từ vựng của bài: gợi ý là nghĩa tiếng Việt, các đội lần lượt điền từ tiếng Anh.',
  rules: ['Ô chữ có tối đa 12 từ. Các đội lần lượt chọn một gợi ý (hàng ngang hoặc hàng dọc) và gõ từ tiếng Anh.', 'Đúng: +100 điểm, chữ hiện lên ô chữ bằng màu của đội. Sai: sang lượt đội sau.', 'Mở 1 chữ để gợi ý: mỗi chữ mở trừ 25 điểm của câu đó (tối thiểu 50).', 'Giải hết ô chữ: đội nhiều điểm nhất thắng.'],
};
