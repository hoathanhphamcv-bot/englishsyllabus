'use client';
import { PageHead } from '@/components/PageHead';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { contentCount } from '@/lib/data';
import { KIND_LABEL, type Game, type Grade, type Lesson, type QKind, type Question, type Template, type Vocab } from '@/lib/types';
import { TEMPLATES } from '@/game/registry';
import { COUNT_OPTIONS, DEFAULT_COUNT } from '@/game/core';
import { Loading, Msg } from '@/components/ui';
import { useMe } from '@/components/Auth';
import { wordwallEmbed } from '@/lib/wordwall';

type F = { template_key: string; title: string; rules: string; players: string; duration: string; time: number; mode: 'q' | 'm' | 'f'; count: number; kinds: string[]; is_favorite: boolean; published: boolean; embed: string };

export default function GameBuilder() {
  const { id, gid } = useParams<{ id: string; gid: string }>();
  const router = useRouter();
  const isNew = gid === 'moi';
  const me = useMe();
  const { data, error } = useLoad(async () => {
    const [lesson, templates, qs, vs, game, lessons, grades] = await Promise.all([
      must(sb.from('lessons').select('*').eq('id', id).maybeSingle()),
      must(sb.from('game_templates').select('*').order('sort_order')),
      must(sb.from('questions').select('id,kind').eq('lesson_id', id)),
      must(sb.from('vocab_items').select('id').eq('lesson_id', id)),
      isNew ? Promise.resolve(null) : must(sb.from('games').select('*').eq('id', gid).maybeSingle()),
      must(sb.from('lessons').select('id,grade_id,unit,title').order('unit')),
      must(sb.from('grades').select('*').order('sort_order')),
    ]);
    return { lesson: lesson as Lesson | null, templates: (templates as Template[]).filter(t => TEMPLATES[t.key]), qs: qs as Question[], vs: vs as Vocab[], game: game as Game | null, lessons: lessons as Lesson[], grades: grades as Grade[] };
  }, [id, gid]);
  const [f, setF] = useState<F | null>(null);
  const [rulesTouched, setRulesTouched] = useState(false);
  const [msg, setMsg] = useState<{ t: string; k?: 'ok' | 'err' }>({ t: '' });
  const [copyTo, setCopyTo] = useState('');

  useEffect(() => {
    if (!data || f) return;
    const g = data.game;
    if (g) setF({ template_key: g.template_key, title: g.title, rules: (g.rules || []).join('\n'), players: g.players, duration: g.duration, time: g.settings?.time ?? 20, mode: g.settings?.mode || 'm', count: g.settings?.count ?? DEFAULT_COUNT, kinds: g.item_filter?.kinds || [], is_favorite: g.is_favorite, published: g.published, embed: g.settings?.url || '' });
    else { const t = data.templates[0]; if (t) setF(fromTemplate(t)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data || !f) return <main className="wrap page"><Loading /></main>;
  const { lesson, templates, qs, vs, game, lessons, grades } = data;
  if (!lesson) return <main className="wrap page"><p className="empty">Không tìm thấy bài học.</p></main>;
  if (!isNew && !game) return <main className="wrap page"><p className="empty">Không tìm thấy trò chơi. <Link href={`/soan/bai/${id}`}>Về bài học</Link></p></main>;
  if (!isNew && !me?.canEdit(game?.owner_id)) return <main className="wrap page stack"><p className="readonly-note">Đây là trò chơi của giáo viên khác — thầy/cô chỉ dùng được, không sửa được.</p><div className="row"><Link className="btn" href={`/play/${gid}`}>{'Chơi'}</Link><Link className="btn ghost" href={`/soan/bai/${id}`}>Về bài học</Link></div></main>;

  const count = contentCount(qs, vs);
  const tpl = templates.find(t => t.key === f.template_key)!;
  const kindsUsed = tpl.content_source === 'vocab' ? [] : (f.kinds.length ? f.kinds.filter(k => tpl.content_kinds.includes(k)) : tpl.content_kinds);
  const have = tpl.content_source === 'vocab' ? count.vocab : kindsUsed.reduce((s, k) => s + (count[k] || 0), 0);
  const haveFor = (t: Template) => (t.content_source === 'vocab' ? count.vocab : t.content_kinds.reduce((s, k) => s + (count[k] || 0), 0));
  const def = TEMPLATES[f.template_key];
  const isWW = f.template_key === 'wordwall';
  const ww = wordwallEmbed(f.embed);

  function fromTemplate(t: Template): F {
    const teams = t.teams_max === 0 ? 'Cả lớp' : t.teams_min === t.teams_max ? `${t.teams_max} đội` : `${t.teams_min}–${t.teams_max} đội`;
    return { template_key: t.key, title: t.name, rules: t.default_rules.join('\n'), players: teams, duration: t.key === 'flashcard' ? '5–10 phút' : '15–30 phút', time: 20, mode: 'm', count: DEFAULT_COUNT, kinds: [], is_favorite: false, published: true, embed: '' };
  }
  const pickTemplate = (t: Template) => setF(cur => {
    const base = fromTemplate(t);
    return { ...base, embed: cur?.embed || '', title: cur && cur.title !== templates.find(x => x.key === cur.template_key)?.name ? cur.title : base.title, rules: rulesTouched && cur ? cur.rules : base.rules, is_favorite: cur?.is_favorite || false, published: cur?.published ?? true };
  });
  const row = () => ({
    lesson_id: lesson.id, template_key: f.template_key, title: f.title.trim() || tpl.name, rules: f.rules.split('\n').map(s => s.trim()).filter(Boolean),
    settings: isWW ? { url: ww.url || '' } : { time: f.time, mode: f.mode, count: f.count }, item_filter: f.kinds.length ? { kinds: kindsUsed } : {}, players: f.players.trim(), duration: f.duration.trim(),
    is_favorite: f.is_favorite, published: f.published, updated_at: new Date().toISOString(),
  });
  const save = async (play = false) => {
    if (isWW && !ww.url) { setMsg({ t: ww.reason || 'Chưa có mã nhúng Wordwall.', k: 'err' }); return; }
    setMsg({ t: 'Đang lưu…' });
    const res = isNew ? await sb.from('games').insert(row()).select('id').single() : await sb.from('games').update(row()).eq('id', gid).select('id').single();
    if (res.error) { setMsg({ t: 'Không lưu được: ' + res.error.message, k: 'err' }); return; }
    const newId = (res.data as { id: string }).id;
    setMsg({ t: 'Đã lưu trò chơi.', k: 'ok' });
    if (play) window.open(`/play/${newId}`, '_blank', 'noopener');
    if (isNew) router.replace(`/soan/bai/${lesson.id}/tro-choi/${newId}`);
  };
  const copy = async () => {
    if (!copyTo) return;
    const { error: e } = await sb.from('games').insert({ ...row(), lesson_id: copyTo, title: f.title.trim() || tpl.name });
    setMsg(e ? { t: 'Không nhân bản được: ' + e.message, k: 'err' } : { t: 'Đã nhân bản trò chơi sang bài đã chọn. Bài đó cần có nội dung phù hợp để chơi.', k: 'ok' });
  };
  const gname = (l: Lesson) => grades.find(g => g.id === l.grade_id)?.name || '';

  return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: `Unit ${lesson.unit}: ${lesson.title}`, href: `/soan/bai/${lesson.id}` }, { label: isNew ? 'Tạo trò chơi' : 'Sửa trò chơi' }]}
        title={isNew ? 'Tạo trò chơi' : `Sửa: ${game?.title}`} icon="play" />
      <div className="steps">
        <section className="step">
          <h3>Chọn mẫu trò chơi</h3>
          <div className="grid">
            {templates.map(t => {
              const n = haveFor(t);
              return <button key={t.key} type="button" className="pick" aria-pressed={f.template_key === t.key} onClick={() => pickTemplate(t)}>
                <b>{t.name}</b><span className="small muted">{t.description}</span>
                {t.key === 'wordwall' ? <span className="small" style={{ fontWeight: 700 }}>Dán mã nhúng từ wordwall.net</span>
                  : <span className="small" style={{ color: n >= t.min_items ? 'var(--good)' : 'var(--warn)', fontWeight: 700 }}>Bài có {n} / cần {t.min_items} {t.content_source === 'vocab' ? 'từ vựng' : 'câu hỏi'}</span>}
              </button>;
            })}
          </div>
        </section>

        <section className="step">
          <h3>{isWW ? 'Dán mã nhúng Wordwall' : 'Chọn nội dung'}</h3>
          {isWW ? <div className="stack" style={{ gap: 10 }}>
            <p className="small muted" style={{ margin: 0 }}>Trên wordwall.net mở hoạt động → bấm <b>Share</b> → biểu tượng <b>&lt;/&gt; Embed</b> → chọn <b>IFrame</b> → <b>Copy</b>, rồi dán vào ô dưới.</p>
            <textarea className="in" rows={3} value={f.embed} onChange={e => setF({ ...f, embed: e.target.value })} placeholder='<iframe src="https://wordwall.net/embed/…" …></iframe>' spellCheck={false} />
            {f.embed.trim() && (ww.url ? <div className="ww-preview"><iframe src={ww.url} title="Xem trước Wordwall" allow="fullscreen; autoplay" allowFullScreen /></div>
              : <p className="small" style={{ margin: 0, color: 'var(--bad)', fontWeight: 700 }}>{ww.reason}</p>)}
          </div> : tpl.content_source === 'vocab'
            ? <p style={{ margin: 0 }}>Mẫu này dùng <b>{count.vocab} từ vựng</b> của bài.</p>
            : <div className="row">{tpl.content_kinds.map(k => {
              const on = !f.kinds.length || f.kinds.includes(k);
              return <label key={k} className="row" style={{ fontWeight: 600, border: '1px solid var(--line)', borderRadius: 10, padding: '6px 12px' }}>
                <input type="checkbox" checked={on} onChange={() => {
                  const all = f.kinds.length ? f.kinds : tpl.content_kinds; const nx = on ? all.filter(x => x !== k) : [...all, k];
                  setF({ ...f, kinds: nx.length === tpl.content_kinds.length ? [] : nx });
                }} />{KIND_LABEL[k as QKind] || k} ({count[k] || 0})</label>;
            })}</div>}
          {!isWW && <p className="small" style={{ margin: '10px 0 0', fontWeight: 700, color: have >= tpl.min_items ? 'var(--good)' : 'var(--warn)' }}>
            {have >= tpl.min_items ? `Đủ nội dung: ${have} mục.` : `Mới có ${have} mục, mẫu này cần ít nhất ${tpl.min_items}. Thêm nội dung ở trang bài trước khi chơi.`}
            {' '}<Link href={`/soan/bai/${lesson.id}`}>Mở kho nội dung của bài</Link></p>}
        </section>

        <section className="step">
          <h3>Luật chơi và cài đặt</h3>
          <div className="g4">
            <label className="f" style={{ gridColumn: 'span 2' }}>Tên trò chơi<input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
            <label className="f">Người chơi<input className="in" value={f.players} onChange={e => setF({ ...f, players: e.target.value })} /></label>
            <label className="f">Thời lượng<input className="in" value={f.duration} onChange={e => setF({ ...f, duration: e.target.value })} /></label>
            {def?.usesTimer && <label className="f">Giây mỗi câu (mặc định)<select className="in" value={f.time} onChange={e => setF({ ...f, time: +e.target.value })}>{[10, 15, 20, 30, 45, 60].map(n => <option key={n} value={n}>{n} giây</option>)}<option value={0}>Không giới hạn</option></select></label>}
            {def?.counts && <label className="f">Số câu hỏi (mặc định)<select className="in" value={f.count} onChange={e => setF({ ...f, count: +e.target.value })}>{COUNT_OPTIONS.map(n => <option key={n} value={n}>{n} câu</option>)}<option value={0}>Tất cả</option></select></label>}
            {def?.modes && <label className="f">Độ dài trận (mặc định)<select className="in" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value as F['mode'] })}><option value="q">Nhanh</option><option value="m">Vừa</option><option value="f">Đầy đủ</option></select></label>}
            <label className="f full">Luật chơi (mỗi dòng một ý)<textarea className="in" rows={5} value={f.rules} onChange={e => { setRulesTouched(true); setF({ ...f, rules: e.target.value }); }} /></label>
            <label className="row" style={{ fontWeight: 600 }}><input type="checkbox" checked={f.published} onChange={e => setF({ ...f, published: e.target.checked })} />Hiện cho học sinh</label>
            <label className="row" style={{ fontWeight: 600 }}><input type="checkbox" checked={f.is_favorite} onChange={e => setF({ ...f, is_favorite: e.target.checked })} />Yêu thích ★</label>
          </div>
        </section>

        <section className="step">
          <h3>Xem trước và lưu</h3>
          <div className="row">
            <button className="btn" onClick={() => save(false)}>Lưu trò chơi</button>
            <button className="btn ghost" onClick={() => save(true)} disabled={isWW ? !ww.url : have < tpl.min_items}>Lưu và chơi thử</button>
            <Msg text={msg.t} kind={msg.k} />
          </div>
          {!isNew && <div className="row" style={{ marginTop: 14, alignItems: 'flex-end' }}>
            <label className="f" style={{ minWidth: 280 }}>Nhân bản trò chơi này sang bài khác
              <select className="in" value={copyTo} onChange={e => setCopyTo(e.target.value)}><option value="">Chọn bài…</option>
                {lessons.filter(l => l.id !== lesson.id).map(l => <option key={l.id} value={l.id}>{gname(l)} · Unit {l.unit}: {l.title}</option>)}</select></label>
            <button className="btn ghost" onClick={copy} disabled={!copyTo}>Nhân bản</button>
          </div>}
        </section>
      </div>
    </main>
  );
}
