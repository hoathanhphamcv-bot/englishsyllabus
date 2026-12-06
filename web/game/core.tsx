'use client';
/* Khung chơi chung (GameShell): đội, điểm, lượt, đồng hồ, âm thanh, toàn màn hình, hoàn tác, màn kết quả.
   Mỗi template chỉ viết phần bàn chơi (Board) và nhận `api` từ khung. */
import { ClassInput } from '@/components/ClassInput';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { QKind, TeamScore } from '@/lib/types';
import './game.css';

// ---------- Kiểu dữ liệu ----------
export type QItem = {
  type: 'q'; id: string; kind: QKind; category: string; points: number; prompt: string; options: string[] | null;
  answer: number | null; answerText: string | null; explanation: string; passage: string | null; passageLabel: string | null; no: number | null;
};
export type VItem = { type: 'v'; id: string; word: string; pos: string; ipa: string; meaning: string; example: string; image: string; audio?: string; video?: string; emoji?: string };
export type Item = QItem | VItem;
export type Team = TeamScore;
/** count: số câu muốn chơi (0 = tất cả) */
export type Settings = { time: number; mode: 'q' | 'm' | 'f'; count: number; [k: string]: unknown };

export type Api = {
  teams: Team[]; turn: number; settings: Settings;
  award: (team: number, pts: number) => void;
  setScore: (team: number, value: number) => void;
  nextTurn: () => void; setTurn: (t: number) => void;
  mark: (n?: number) => void; end: () => void;
  sound: typeof SND; confetti: (n?: number) => void;
};
export type BoardProps = { items: Item[]; api: Api };
export type TemplateDef = {
  key: string; name: string; source: 'questions' | 'vocab'; kinds?: QKind[]; minItems: number;
  teamsMin: number; teamsMax: number; usesTimer: boolean; defaultTime?: number; modes?: boolean; theme?: string;
  Board: (p: BoardProps) => React.ReactElement;
  /** Mô tả và luật mặc định, dùng khi chưa kết nối Supabase */
  description?: string; rules?: string[];
  /** Cho giáo viên chọn số câu; perItem: mỗi mục nội dung tạo được tối đa bao nhiêu câu */
  counts?: boolean; perItem?: number;
};

export const COUNT_OPTIONS = [10, 15, 20, 25, 30];
export const DEFAULT_COUNT = 15;
/** Số câu có thể chơi với lượng nội dung hiện có */
export const capacity = (def: Pick<TemplateDef, 'perItem'>, n: number) => n * (def.perItem || 1);

/** Chọn n câu, chia đều các mức điểm (100/200/300…), xếp từ dễ đến khó */
export function pickBalanced(list: QItem[], n: number): QItem[] {
  const groups = new Map<number, QItem[]>();
  list.forEach(q => groups.set(q.points, [...(groups.get(q.points) || []), q]));
  const keys = [...groups.keys()].sort((a, b) => a - b);
  const pools = keys.map(k => shuffleArr(groups.get(k)!));
  if (!n || n >= list.length) return keys.flatMap((_, i) => pools[i]);
  const take = keys.map(() => 0);
  for (let left = n; left > 0;) { let moved = false; for (let i = 0; i < keys.length && left > 0; i++) if (take[i] < pools[i].length) { take[i]++; left--; moved = true; } if (!moved) break; }
  return keys.flatMap((_, i) => pools[i].slice(0, take[i]));
}
function shuffleArr<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

// ---------- Âm thanh (WebAudio, không cần file) ----------
let AC: AudioContext | null = null; let muted = false;
const ac = () => {
  if (typeof window === 'undefined') return null;
  if (!AC) { try { AC = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { return null; } }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
};
function tone(f: number, d: number, type: OscillatorType, when: number, v: number) {
  const a = ac(); if (!a || muted) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + when;
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.05);
}
function noise(d: number, when: number, v: number) {
  const a = ac(); if (!a || muted) return;
  const n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(a.destination); s.start(a.currentTime + when);
}
export const SND = {
  ok() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', i * 0.08, 0.2)); },
  no() { tone(190, 0.4, 'sawtooth', 0, 0.12); tone(140, 0.5, 'sawtooth', 0.14, 0.12); },
  tick() { tone(1250, 0.05, 'square', 0, 0.05); },
  open() { tone(880, 0.12, 'triangle', 0, 0.15); tone(1320, 0.2, 'triangle', 0.08, 0.15); },
  pop() { for (let i = 0; i < 9; i++) noise(0.1, i * 0.07 + Math.random() * 0.05, 0.4); },
  spin() { for (let i = 0; i < 14; i++) tone(700 + i * 20, 0.04, 'square', i * 0.12, 0.04); },
};

// ---------- Pháo hoa giấy (hoa đào) ----------
type P = { x: number; y: number; vx: number; vy: number; r: number; a: number; va: number; c: string; life: number };
let parts: P[] = []; let raf = 0;
export function confetti(n = 60) {
  if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.getElementById('cf') as HTMLCanvasElement | null; if (!cv) return;
  const cx = cv.getContext('2d'); if (!cx) return;
  cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#ff8fb1', '#f7c948', '#d4202a', '#ffd6e2'];
  for (let i = 0; i < n; i++) parts.push({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.3, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: 5 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.2, c: cols[i % 4], life: 0 });
  const step = () => {
    cx.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter(p => p.y < cv.height + 30 && p.life < 400);
    for (const p of parts) { p.life++; p.x += p.vx + Math.sin(p.life / 15); p.y += p.vy; p.a += p.va; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.beginPath(); cx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, 7); cx.fill(); cx.restore(); }
    raf = parts.length ? requestAnimationFrame(step) : 0;
  };
  if (!raf) raf = requestAnimationFrame(step);
}

// ---------- Đồng hồ đếm ngược ----------
/** Đổi `runKey` để bắt đầu lại; sec = 0 nghĩa là không giới hạn */
export function Timer({ sec, runKey, paused, onEnd }: { sec: number; runKey: string | number; paused?: boolean; onEnd: () => void }) {
  const [left, setLeft] = useState(sec * 1000);
  const endRef = useRef(onEnd); endRef.current = onEnd;
  useEffect(() => { setLeft(sec * 1000); }, [runKey, sec]);
  useEffect(() => {
    if (!sec || paused) return;
    const until = performance.now() + left; let last = Math.ceil(left / 1000);
    const id = setInterval(() => {
      const l = Math.max(0, until - performance.now()); setLeft(l);
      const s = Math.ceil(l / 1000); if (s !== last) { last = s; if (s <= 5 && s > 0) SND.tick(); }
      if (l <= 0) { clearInterval(id); endRef.current(); }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, sec, paused]);
  if (!sec) return null;
  const s = Math.ceil(left / 1000);
  return (
    <div className={'timer' + (s <= 5 ? ' hot' : '')} aria-live="off">
      <div className="bar"><i style={{ width: `${(left / (sec * 1000)) * 100}%` }} /></div><b>{s}</b>
    </div>
  );
}

// ---------- Khung chơi ----------
const TEAM_NAMES = ['Đội Rồng', 'Đội Phượng', 'Đội Hổ', 'Đội Hạc'];
export type ShellProps = {
  def: TemplateDef; title: string; subtitle: string; rules: string[]; items: Item[];
  initial: Partial<Settings>; backHref: string; onSave?: (teams: Team[], className: string, tiles: number) => Promise<boolean>;
  /** Dùng trong chế độ Dạy: nút quay lại giáo án thay cho link về bài học */
  onExit?: () => void; backLabel?: string;
};

export function GameShell({ def, title, subtitle, rules, items, initial, backHref, onSave, onExit, backLabel = 'Về bài học' }: ShellProps) {
  const [phase, setPhase] = useState<'setup' | 'play' | 'end'>('setup');
  const [nTeams, setNTeams] = useState(Math.max(def.teamsMin, Math.min(def.teamsMax, (initial.teams as number) || 2)));
  const [names, setNames] = useState(TEAM_NAMES);
  const [cls, setCls] = useState('');
  const cap = capacity(def, items.length);
  const [settings, setSettings] = useState<Settings>({ time: initial.time ?? def.defaultTime ?? 20, mode: initial.mode || 'm', count: Math.min(initial.count ?? DEFAULT_COUNT, cap) || cap });
  const [teams, setTeams] = useState<Team[]>([]);
  const [turn, setTurnS] = useState(0);
  const [hist, setHist] = useState<number[][]>([]);
  const [pops, setPops] = useState<{ id: number; team: number; d: number }[]>([]);
  const [tiles, setTiles] = useState(0);
  const [mute, setMute] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [round, setRound] = useState(0);
  const saved = useRef(false);

  useEffect(() => { muted = mute; }, [mute]);
  const enough = items.length >= def.minItems;

  const pop = (team: number, d: number) => {
    if (!d) return; const id = Math.random();
    setPops(p => [...p, { id, team, d }]); setTimeout(() => setPops(p => p.filter(x => x.id !== id)), 1300);
  };
  const teamsRef = useRef<Team[]>([]);
  const commit = (next: Team[], cur: Team[]) => { setHist(h => [...h.slice(-60), cur.map(t => t.score)]); teamsRef.current = next; setTeams(next); };
  const award = useCallback((team: number, pts: number) => {
    const cur = teamsRef.current; if (!cur[team]) return;
    const next = cur.map((t, i) => i === team ? { ...t, score: Math.max(0, t.score + pts) } : t);
    commit(next, cur); pop(team, next[team].score - cur[team].score);
  }, []);
  const setScore = useCallback((team: number, value: number) => {
    const cur = teamsRef.current; if (!cur[team]) return;
    const next = cur.map((t, i) => i === team ? { ...t, score: Math.max(0, value) } : t);
    commit(next, cur); pop(team, next[team].score - cur[team].score);
  }, []);
  const undo = () => { const last = hist.at(-1); if (!last) return; const next = teamsRef.current.map((t, i) => ({ ...t, score: last[i] })); teamsRef.current = next; setTeams(next); setHist(h => h.slice(0, -1)); };

  const start = () => {
    ac(); SND.open();
    const ts = Array.from({ length: def.teamsMax ? nTeams : 0 }, (_, i) => ({ name: (names[i] || '').trim() || `Đội ${i + 1}`, score: 0 }));
    teamsRef.current = ts; setTeams(ts); setTurnS(ts.length ? Math.floor(Math.random() * ts.length) : 0); setHist([]); setTiles(0);
    saved.current = false; setSaveMsg(''); setConfirmEnd(false); setRound(r => r + 1); setPhase('play');
  };
  const end = useCallback(() => setPhase('end'), []);

  // Lưu kết quả khi kết thúc
  useEffect(() => {
    if (phase !== 'end') return;
    if (teams.length) { SND.ok(); SND.pop(); confetti(160); }
    if (saved.current || !onSave || !teams.length) return;
    if (!tiles) { setSaveMsg('Chưa chơi câu nào nên không lưu kết quả.'); return; }
    saved.current = true; setSaveMsg('Đang lưu kết quả…');
    onSave(teams, cls.trim(), tiles).then(ok => { setSaveMsg(ok ? 'Đã lưu kết quả trận đấu.' : 'Chưa lưu được kết quả (mất kết nối?).'); if (!ok) saved.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const api: Api = useMemo(() => ({
    teams, turn, settings, award, setScore,
    nextTurn: () => setTurnS(t => (teams.length ? (t + 1) % teams.length : 0)),
    setTurn: (t: number) => setTurnS(t), mark: (n = 1) => setTiles(x => x + n), end,
    sound: SND, confetti,
  }), [teams, turn, settings, award, setScore, end]);

  const fs = () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch { /* bỏ qua */ } };
  const Board = def.Board;
  const best = Math.max(0, ...teams.map(t => t.score));
  const winners = teams.filter(t => t.score === best);

  return (
    <div className={'game ' + (def.theme || '')}>
      <canvas id="cf" aria-hidden="true" />
      <header className="g-top">
        <div className="g-title">
          {onExit ? <button className="g-back" onClick={onExit}>← {backLabel}</button> : <Link className="g-back" href={backHref}>← {backLabel}</Link>}
          <h1>{title}</h1><p>{subtitle}</p>
        </div>
        {phase === 'play' && <div className="g-tools">
          {teams.length > 0 && <button className="g-tb" onClick={undo} disabled={!hist.length}>Hoàn tác điểm</button>}
          <button className="g-tb" aria-pressed={mute} onClick={() => setMute(m => !m)}>Âm thanh: {mute ? 'tắt' : 'bật'}</button>
          <button className="g-tb" onClick={fs}>Toàn màn hình</button>
          <button className="g-tb" onClick={() => { if (confirmEnd) end(); else { setConfirmEnd(true); setTimeout(() => setConfirmEnd(false), 3000); } }}>{confirmEnd ? 'Bấm lần nữa để kết thúc' : 'Kết thúc'}</button>
        </div>}
      </header>

      {phase === 'setup' && (
        <form className="g-setup" onSubmit={e => { e.preventDefault(); if (enough) start(); }}>
          <h2>Chuẩn bị trận đấu</h2>
          {def.teamsMax > 0 && <>
            {def.teamsMax > def.teamsMin && <div><b>Số đội</b><div className="g-seg">
              {Array.from({ length: def.teamsMax - def.teamsMin + 1 }, (_, i) => def.teamsMin + i).map(n =>
                <label key={n}><input type="radio" name="nt" checked={nTeams === n} onChange={() => setNTeams(n)} />{n} đội</label>)}
            </div></div>}
            <div className="g-names">
              {Array.from({ length: nTeams }, (_, i) => (
                <label key={i} className="f">Đội {i + 1}<input className="in" maxLength={24} value={names[i]} style={{ borderLeft: `10px solid var(--t${i})` }}
                  onChange={e => setNames(ns => ns.map((n, j) => j === i ? e.target.value : n))} /></label>))}
            </div>
          </>}
          <div className="g-names">
            {def.teamsMax > 0 && <label className="f">Tên lớp (không bắt buộc)<ClassInput className="in" maxLength={30} placeholder="Ví dụ: 8A1" value={cls} onChange={e => setCls(e.target.value)} /></label>}
            {def.usesTimer && <label className="f">Thời gian mỗi câu
              <select className="in" value={settings.time} onChange={e => setSettings(s => ({ ...s, time: +e.target.value }))}>
                {[10, 15, 20, 30, 45, 60].map(n => <option key={n} value={n}>{n} giây</option>)}<option value={0}>Không giới hạn</option>
              </select></label>}
            {def.counts && <label className="f">Số câu hỏi
              <select className="in" value={settings.count >= cap ? 0 : settings.count} onChange={e => setSettings(s => ({ ...s, count: +e.target.value || cap }))}>
                {COUNT_OPTIONS.filter(n => n < cap).map(n => <option key={n} value={n}>{n} câu</option>)}<option value={0}>Tất cả ({cap} câu)</option>
              </select></label>}
            {def.modes && <label className="f">Độ dài trận
              <select className="in" value={settings.mode} onChange={e => setSettings(s => ({ ...s, mode: e.target.value as Settings['mode'] }))}>
                <option value="q">Nhanh (~15 phút)</option><option value="m">Vừa (~25 phút)</option><option value="f">Đầy đủ (cả bài)</option>
              </select></label>}
          </div>
          {rules.length > 0 && <div><b>Luật chơi</b><ul className="g-rules">{rules.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
          <div className="row between">
            <span className="muted">{items.length} mục nội dung{!enough && ` — cần ít nhất ${def.minItems} để chơi`}</span>
            <button className="btn g-big" type="submit" disabled={!enough}>Bắt đầu chơi</button>
          </div>
        </form>
      )}

      {phase === 'play' && <>
        {teams.length > 0 && <div className="g-score" style={{ gridTemplateColumns: `repeat(${teams.length}, minmax(0,1fr))` }}>
          {teams.map((t, i) => (
            <div key={i} className={'g-team' + (i === turn ? ' on' : '')} style={{ ['--tc' as string]: `var(--t${i})` }}>
              <div className="tn">{t.name}</div><div className="ts">{t.score}</div>
              {i === turn && <span className="g-turn">Đến lượt</span>}
              <div className="adj"><button onClick={() => award(i, -50)} aria-label={`Trừ 50 điểm ${t.name}`}>−50</button><button onClick={() => award(i, 50)} aria-label={`Cộng 50 điểm ${t.name}`}>+50</button></div>
              {pops.filter(p => p.team === i).map(p => <span key={p.id} className={'g-pop ' + (p.d > 0 ? 'pos' : 'neg')}>{p.d > 0 ? '+' : ''}{p.d}</span>)}
            </div>))}
        </div>}
        <main className="g-main"><Board key={round} items={items} api={api} /></main>
      </>}

      {phase === 'end' && (
        <div className="g-end">
          <h2>{!teams.length ? 'Hết giờ học rồi!' : winners.length > 1 ? 'Hòa nhau!' : `${winners[0].name} chiến thắng!`}</h2>
          {teams.length > 0 && <div className="g-fin">{teams.map((t, i) => <span key={i} style={{ color: `var(--t${i})` }}>{t.name}<strong>{t.score}</strong></span>)}</div>}
          {saveMsg && <p className="muted">{saveMsg}</p>}
          <div className="row" style={{ justifyContent: 'center' }}>
            {onExit ? <button className="btn ghost" onClick={onExit}>{backLabel}</button> : <Link className="btn ghost" href={backHref}>{backLabel}</Link>}
            <button className="btn" onClick={() => setPhase('setup')}>Chơi ván mới</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Phần dùng chung cho các template có câu hỏi ----------
export function blankify(s: string) {
  const parts = s.split(/(_{3,})/);
  return parts.map((p, i) => /^_{3,}$/.test(p) ? <span key={i} className="blank">______</span> : <span key={i}>{p}</span>);
}
export function Passage({ q }: { q: QItem }) {
  if (!q.passage) return null;
  const re = q.no ? new RegExp(`(\\(${q.no}\\)\\s*_{2,})`) : /(_{3,})/;
  const parts = q.passage.split(re);
  return <div className="g-psg"><small>Đoạn văn {q.passageLabel || ''}</small><p>{parts.map((p, i) => re.test(p) ? <mark key={i}>{p}</mark> : <span key={i}>{p}</span>)}</p></div>;
}
/** Đọc một từ: có file ghi âm thì phát file, không thì dùng giọng đọc của trình duyệt */
export const speak = (text: string, audio?: string) => {
  if (audio) { try { void new Audio(audio).play().catch(() => speak(text)); return; } catch { /* rơi xuống giọng đọc */ } }
  try { const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* trình duyệt không hỗ trợ */ }
};
