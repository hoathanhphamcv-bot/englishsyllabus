'use client';
/* Thi nấu ăn (Cooking Kitchen) — làm lại y hệt file HTML "Cooking Verbs Kitchen" của giáo viên,
   nhưng lấy nội dung từ bài học: từ vựng (ảnh/video, phiên âm, nghĩa) + câu trắc nghiệm A–D của bài. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { Item, QItem, VItem } from '../core';
import './cook.css';

export type CookProps = {
  title: string; subtitle: string; items: Item[]; back: string; backLabel?: string; storeKey?: string;
  onExit?: () => void; onSave?: (teams: { name: string; score: number }[], cls: string, tiles: number) => void;
};

const TM: [string, string, string][] = [['Đội Phở', '🍜', '#E8452C'], ['Đội Bánh Mì', '🥖', '#2F7DE1'], ['Đội Gỏi Cuốn', '🌯', '#D99A00'], ['Đội Chè', '🍧', '#8E44C9']];
const DISH: [string, string[]][] = [['Omelette phô mai', ['🥚', '🧅', '🫑', '🧀']], ['Gỏi cuốn tôm', ['🦐', '🥕', '🥬', '🍚']], ['Pancake sáng', ['🥛', '🌾', '🧈', '🍯']], ['Gà nướng', ['🍗', '🧄', '🌶️', '🍋']], ['Salad cà chua', ['🍅', '🥒', '🥬', '🫒']]];
const CUS = ['🧑‍🦱', '👵', '👨‍🦳', '👧', '🧔', '👩‍🦰'];
const MEDALS = ['🥇', '🥈', '🥉', '4️⃣'];

const nm = (w: string) => w.replace(/ \(.*\)/, '').trim();
const low = (s: string) => s.toLowerCase().replace(/[“”"'’.!?,]/g, '').replace(/\s+/g, ' ').trim();
function sh<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [b[i], b[j]] = [b[j], b[i]]; } return b; }
const isPhrase = (v: VItem) => /phr/i.test(v.pos) || nm(v.word).includes(' ');

function beep(ok: boolean) {
  try {
    const c = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    (ok ? [660, 880] : [300, 200]).forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.type = 'triangle'; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(.12, c.currentTime + i * .14); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + i * .14 + .16);
      o.start(c.currentTime + i * .14); o.stop(c.currentTime + i * .14 + .18);
    });
  } catch { /* không có âm thanh */ }
}
function say(v: VItem) {
  if (v.audio) { try { void new Audio(v.audio).play(); return; } catch { /* dùng giọng đọc */ } }
  try { const u = new SpeechSynthesisUtterance(v.word.replace(/…|\(.*\)/g, '').split('=')[0]); u.lang = 'en-GB'; u.rate = .85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* trình duyệt không hỗ trợ */ }
}
const hasMedia = (v: VItem) => !!(v.video || v.image);
function Media({ v, cls }: { v: VItem; cls: string }) {
  if (v.video) return <video key={v.video} className={cls} src={v.video} poster={v.image || undefined} autoPlay muted loop playsInline />;
  if (v.image) return <img className={cls} src={v.image} alt="" />;
  return <div className={cls + ' k-emo k-qe'}>{v.emoji || '🍳'}</div>;
}

// ---------- Câu hỏi ----------
type Opt = { l: string; ok: boolean };
type Q = { t: 'img' | 'gap' | 'meaning' | 'word' | 'col'; v?: VItem; p?: string; o: Opt[] };

function opts4(a: VItem, pool: VItem[], lab: (v: VItem) => string): Opt[] {
  const seen = new Set([low(lab(a))]);
  const d = sh(pool.filter(x => x !== a)).filter(x => { const k = low(lab(x)); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
  return sh([a, ...d]).map(x => ({ l: lab(x), ok: x === a }));
}
const mcqOpts = (q: QItem): Opt[] => sh((q.options || []).map((l, k) => ({ l, ok: k === q.answer })));
const gapText = (q: QItem) => (q.passage ? q.passage + ' ' : '') + q.prompt;

function buildDeck(vocab: VItem[], mcqs: QItem[], total: number): Q[] {
  // Câu điền từ gắn với từ đích: đáp án đúng trùng với từ (hoặc là chữ đầu của cụm từ)
  const gapOf = new Map<VItem, QItem[]>();
  for (const q of mcqs) {
    const ans = low(q.options?.[q.answer ?? -1] || ''); if (!ans) continue;
    const v = vocab.find(x => low(nm(x.word)) === ans) || vocab.find(x => low(nm(x.word)).startsWith(ans + ' '));
    if (v) gapOf.set(v, [...(gapOf.get(v) || []), q]);
  }
  const used = new Set([...gapOf.values()].flat());
  const colPool = mcqs.filter(q => !used.has(q)).length ? mcqs.filter(q => !used.has(q)) : mcqs;
  const withMedia = vocab.filter(hasMedia); const targets = vocab;
  const out: Q[] = []; let d: VItem[] = [];
  for (let i = 0; i < total; i++) {
    if (i % 6 === 5 && colPool.length) { const q = colPool[Math.random() * colPool.length | 0]; out.push({ t: 'col', p: gapText(q), o: mcqOpts(q) }); continue; }
    if (!d.length) d = sh(targets);
    const a = d.pop()!; const gi = gapOf.get(a) || [];
    const kinds: Q['t'][] = []; if (hasMedia(a)) kinds.push('img'); if (gi.length) kinds.push('gap'); kinds.push('meaning', 'word');
    const t = kinds[Math.random() * kinds.length | 0];
    const pool = hasMedia(a) && withMedia.length >= 4 ? withMedia : vocab;
    if (t === 'img') out.push({ t, v: a, o: opts4(a, pool, x => nm(x.word)) });
    else if (t === 'gap') { const q = gi[Math.random() * gi.length | 0]; out.push({ t, v: a, p: gapText(q), o: mcqOpts(q) }); }
    else if (t === 'meaning') out.push({ t, v: a, o: opts4(a, vocab, x => x.meaning) });
    else out.push({ t, v: a, p: a.meaning, o: opts4(a, pool, x => nm(x.word)) });
  }
  return out;
}

type TeamS = { n: string; e: string; c: string; slots: string[]; dish: number; served: number; ing: number };
type G = { T: number; total: number; qs: Q[]; i: number; cur: number; teams: TeamS[] };

// ---------- Component ----------
export function CookGame({ title, subtitle, items, back, backLabel = 'Về bài học', storeKey = 'ck', onExit, onSave }: CookProps) {
  const vocab = useMemo(() => items.filter((x): x is VItem => x.type === 'v' && !!x.word && !!x.meaning), [items]);
  const mcqs = useMemo(() => items.filter((x): x is QItem => x.type === 'q' && x.kind === 'mcq' && !!x.options?.length && x.answer != null), [items]);
  const [tab, setTab] = useState<1 | 2>(1);
  const fs = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); };

  return (
    <div className="ck">
      <div className="k-wrap">
        <header className="k-head">
          <img src="/brand/ishine.webp" alt="i-SHINE" />
          <div><h1>{title}</h1><p>i-SHINE English Center · {subtitle}</p></div>
          <nav className="k-nav">
            <button aria-pressed={tab === 1} onClick={() => setTab(1)}>Flashcard</button>
            <button aria-pressed={tab === 2} onClick={() => setTab(2)}>Thi nấu ăn</button>
            <button className="k-sm" onClick={fs} title="Toàn màn hình">⛶</button>
            {onExit ? <button className="k-sm" onClick={onExit}>← {backLabel}</button> : <Link className="k-sm" href={back}>← {backLabel}</Link>}
          </nav>
        </header>
        <main>
          {!vocab.length ? <div className="k-paper k-empty">Bài này chưa có từ vựng để chơi.</div>
            : tab === 1 ? <Flash vocab={vocab} storeKey={storeKey} /> : <Game vocab={vocab} mcqs={mcqs} onSave={onSave} />}
        </main>
      </div>
    </div>
  );
}

// ---------- FLASHCARD ----------
function Flash({ vocab, storeKey }: { vocab: VItem[]; storeKey: string }) {
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<'all' | 'word' | 'col' | 'todo'>('all');
  const [order, setOrder] = useState<VItem[] | null>(null);
  const [i, setI] = useState(0); const [flip, setFlip] = useState(false);
  useEffect(() => { try { setKnown(new Set(JSON.parse(localStorage.getItem(storeKey) || '[]'))); } catch { /* bỏ qua */ } }, [storeKey]);
  const save = (s: Set<string>) => { setKnown(new Set(s)); try { localStorage.setItem(storeKey, JSON.stringify([...s])); } catch { /* bỏ qua */ } };
  const nW = vocab.filter(v => !isPhrase(v)).length, nC = vocab.length - nW;
  const base = (order || vocab).filter(v => mode === 'all' || (mode === 'word' && !isPhrase(v)) || (mode === 'col' && isPhrase(v)) || (mode === 'todo' && !known.has(v.id)));
  const L = base; const w = L[Math.min(i, L.length - 1)];
  const pick = (m: typeof mode) => { setMode(m); setOrder(null); setI(0); setFlip(false); };
  const ch = (k: typeof mode, t: string) => <button className="k-chip" aria-pressed={mode === k} onClick={() => pick(k)}>{t}</button>;
  const go = (d: number) => { setI(x => (x + d + L.length) % L.length); setFlip(false); };
  return (
    <div className="k-paper">
      <div className="k-chips">{ch('all', `Tất cả (${vocab.length})`)}{nW > 0 && nC > 0 && <>{ch('word', `Từ đơn (${nW})`)}{ch('col', `Cụm từ (${nC})`)}</>}{ch('todo', 'Chưa thuộc')}</div>
      {!w ? <p className="k-qt">Không còn thẻ nào ở mục này. Bạn đã thuộc hết rồi!</p> : <>
        <div className="k-stat"><span>Thẻ {Math.min(i, L.length - 1) + 1}/{L.length}</span><span>Đã thuộc {vocab.filter(v => known.has(v.id)).length}/{vocab.length}</span></div>
        <div className={'k-fc' + (flip ? ' flip' : '')} tabIndex={0} role="button" aria-label="Lật thẻ" onClick={() => setFlip(f => !f)}
          onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setFlip(f => !f); } }}>
          <div className="k-in">
            <div className="k-face k-front"><Media v={w} cls="k-m" /><span className="k-hint">Chạm để lật thẻ</span></div>
            <div className="k-face k-back">{w.pos && <span className="k-pos">{w.pos}</span>}<div className="k-w">{w.word}</div><div className="k-ipa">{w.ipa}</div><div className="k-vi">{w.meaning}</div></div>
          </div>
        </div>
        <div className="k-row">
          <button className="k-btn alt" onClick={() => go(-1)} aria-label="Thẻ trước">◀ Trước</button>
          <button className="k-btn alt" onClick={() => say(w)}>🔊 Nghe</button>
          <button className={'k-btn ' + (known.has(w.id) ? 'k-done' : 'alt')} onClick={() => { const s = new Set(known); if (s.has(w.id)) s.delete(w.id); else s.add(w.id); save(s); }}>{known.has(w.id) ? '✓ Đã thuộc' : 'Đánh dấu đã thuộc'}</button>
          <button className="k-btn alt" onClick={() => { setOrder(sh(vocab)); setI(0); setFlip(false); }}>🔀 Xáo bài</button>
          <button className="k-btn" onClick={() => go(1)}>Sau ▶</button>
        </div>
      </>}
    </div>
  );
}

// ---------- THI NẤU ĂN ----------
type Set_ = { n: number; q: number; t: number; names: string[] };
function Game({ vocab, mcqs, onSave }: { vocab: VItem[]; mcqs: QItem[]; onSave?: CookProps['onSave'] }) {
  const [S, setS] = useState<Set_>({ n: 2, q: 8, t: 0, names: TM.map(t => t[0]) });
  const [g, setG] = useState<G | null>(null);
  const [end, setEnd] = useState(false);
  const [ans, setAns] = useState<number | null>(null); // null = chưa trả lời, -1 = hết giờ
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const [left, setLeft] = useState(0);
  const nxRef = useRef<HTMLButtonElement>(null);

  const start = () => {
    const T = S.n, total = S.q * T;
    setG({ T, total, qs: buildDeck(vocab, mcqs, total), i: 0, cur: 0, teams: TM.slice(0, T).map((t, i) => ({ n: S.names[i] || t[0], e: t[1], c: t[2], slots: [], dish: i, served: 0, ing: 0 })) });
    setEnd(false); setAns(null); setMsg(null); setLeft(S.t);
  };
  const q = g && !end ? g.qs[g.i] : null;

  // Đồng hồ mỗi câu
  useEffect(() => {
    if (!q || !S.t || ans !== null) return;
    if (left <= 0) { answer(-1); return; }
    const id = setTimeout(() => setLeft(l => l - 1), 1000); return () => clearTimeout(id);
  });
  useEffect(() => { if (ans !== null) nxRef.current?.focus(); }, [ans]);

  function answer(k: number) {
    if (!g || !q || ans !== null) return;
    const ok = k >= 0 && q.o[k].ok; beep(ok); setAns(k);
    const teams = g.teams.map(t => ({ ...t, slots: [...t.slots] })); const t = teams[g.cur];
    if (ok) {
      const dd = DISH[t.dish % DISH.length]; t.slots.push(dd[1][t.slots.length]); t.ing++;
      let m = `Chính xác! ${t.n} lấy được ${dd[1][t.slots.length - 1]} về đĩa.`;
      if (t.slots.length === 4) { t.served++; m = `🎉 ${t.n} hoàn thành món ${dd[0]}! Khách ${CUS[Math.random() * CUS.length | 0]} nói: “Ngon quá!”`; t.slots = []; t.dish++; }
      setMsg({ t: m, bad: false });
    } else setMsg({ t: (k < 0 ? 'Hết giờ! ' : 'Chưa đúng! ') + 'Đáp án đúng: ' + q.o.find(o => o.ok)!.l + '. Lượt sau thử lại nhé.', bad: true });
    setG({ ...g, teams });
  }
  const next = () => {
    if (!g) return;
    if (g.i === g.total - 1) { setEnd(true); onSave?.(g.teams.map(t => ({ name: t.n, score: t.ing })), '', g.total); return; }
    setG({ ...g, i: g.i + 1, cur: (g.cur + 1) % g.T }); setAns(null); setMsg(null); setLeft(S.t);
  };
  // Phím A–D / 1–4 để chọn đáp án, Enter để sang câu
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || !q) return;
      const k = 'abcde'.indexOf(e.key.toLowerCase()), n = '12345'.indexOf(e.key), j = k >= 0 ? k : n;
      if (ans === null && j >= 0 && j < q.o.length) answer(j);
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });

  // Màn kết quả
  if (g && end) {
    const r = [...g.teams].sort((a, b) => b.served - a.served || b.ing - a.ing);
    const top = r[0], tie = r[1] && r[1].served === top.served && r[1].ing === top.ing;
    return (
      <div className="k-paper"><h2>{tie ? 'Hòa nhau! Cả bếp cùng giỏi 👏' : '🏆 ' + top.n + ' thắng cuộc!'}</h2>
        <div className="k-rank">{r.map((t, i) => <div key={i} className="k-rk" style={{ ['--c' as string]: t.c }}><span>{MEDALS[i]}</span><b>{t.e} {t.n}</b><span>{t.served} món · {t.ing} nguyên liệu</span></div>)}</div>
        <div className="k-row"><button className="k-btn" onClick={start}>Chơi lại cùng các đội</button><button className="k-btn alt" onClick={() => { setG(null); setEnd(false); }}>Đổi cài đặt</button></div>
      </div>
    );
  }

  // Màn chuẩn bị
  if (!g || !q) {
    const ch = (k: 'n' | 'q' | 't', v: number, t: string) => <button key={v} className="k-chip" aria-pressed={S[k] === v} onClick={() => setS({ ...S, [k]: v })}>{t}</button>;
    return (
      <div className="k-paper k-setup"><h2>Thi nấu ăn: giành nguyên liệu, phục vụ thực khách</h2>
        <p>Các đội lần lượt trả lời câu hỏi về từ vựng của bài. Trả lời đúng để lấy 1 nguyên liệu vào đĩa. Đủ 4 nguyên liệu là hoàn thành một món và phục vụ khách. Đội nấu xong nhiều món nhất sẽ thắng.</p>
        <label>Số đội</label><div className="k-chips">{[2, 3, 4].map(n => ch('n', n, n + ' đội'))}</div>
        <label>Tên đội</label>
        <div className="k-tn">{TM.slice(0, S.n).map((t, i) => <div key={i}><span style={{ fontSize: 22 }}>{t[1]}</span>
          <input type="text" value={S.names[i]} maxLength={20} aria-label={`Tên đội ${i + 1}`} onChange={e => { const names = [...S.names]; names[i] = e.target.value; setS({ ...S, names }); }} /></div>)}</div>
        <label>Số câu hỏi cho mỗi đội</label><div className="k-chips">{[6, 8, 10, 12].map(n => ch('q', n, n + ' câu'))}</div>
        <label>Thời gian trả lời mỗi câu</label><div className="k-chips">{([[0, 'Không giới hạn'], [15, '15 giây'], [30, '30 giây']] as [number, string][]).map(a => ch('t', a[0], a[1]))}</div>
        <div className="k-row"><button className="k-btn" onClick={start}>Bắt đầu nấu!</button></div>
      </div>
    );
  }

  // Đang chơi
  const tmn = g.teams[g.cur]; const last = g.i === g.total - 1;
  return (
    <>
      <div className="k-score">{g.teams.map((t, i) => { const dd = DISH[t.dish % DISH.length]; return (
        <div key={i} className={'k-team' + (i === g.cur ? ' on' : '')} style={{ ['--c' as string]: t.c }}>
          <span className="k-star">⭐ {t.served}</span><b>{t.e} {t.n}</b><small>{dd[0]}</small>
          <div className="k-slots">{dd[1].map((e, k) => <span key={k + '-' + t.dish} className={'k-slot' + (k < t.slots.length ? ' f' : '')}>{k < t.slots.length ? e : ''}</span>)}</div>
        </div>); })}</div>
      <div className="k-q">
        <div className="k-qh"><span>Câu {g.i + 1}/{g.total} · Lượt của {tmn.e} {tmn.n}</span><span>{S.t ? '⏱ ' + left + 's' : ''}</span></div>
        {!!S.t && <div className="k-bar"><i style={{ width: (left / S.t * 100) + '%' }} /></div>}
        {q.t === 'img' && q.v ? <><Media v={q.v} cls="k-qm" /><div className="k-qt">Hành động nấu ăn nào đang diễn ra?</div></>
          : q.t === 'meaning' && q.v ? <div className="k-qt">{nm(q.v.word)}<span className="k-ipa">{q.v.ipa}</span>Nghĩa của từ này là gì?</div>
          : q.t === 'word' ? <div className="k-qt">“{q.p}”<span className="k-ipa">Chọn từ tiếng Anh đúng</span></div>
          : <div className="k-qt">{(q.p || '').split(/_{2,}/).map((s, k, a) => <span key={k}>{s}{k < a.length - 1 && <u>{' '.repeat(6)}</u>}</span>)}</div>}
        <div className="k-opts">{q.o.map((o, k) => (
          <button key={g.i + '-' + k} className={'k-opt' + (ans !== null && o.ok ? ' ok' : ans === k && !o.ok ? ' no' : '')} disabled={ans !== null} onClick={() => answer(k)}>
            <kbd>{'ABCDE'[k]}</kbd>{o.l}</button>))}</div>
        {msg && <><div className={'k-fb' + (msg.bad ? ' bad' : '')}>{msg.t}</div>
          <div className="k-row"><button ref={nxRef} className="k-btn" onClick={next}>{last ? 'Xem kết quả' : 'Câu tiếp theo'}</button></div></>}
      </div>
    </>
  );
}
