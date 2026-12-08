'use client';
import { PageHead } from '@/components/PageHead';
import { useState } from 'react';
import Link from 'next/link';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { fold } from '@/lib/util';
import type { Game, Grade, Lesson, Template } from '@/lib/types';
import { Loading, Msg, NotConfigured, RulesDialog } from '@/components/ui';
import { GameBadge, Icon } from '@/components/Icon';
import { GradeTabs, gradeKeyOf, useGradeParam } from '@/components/GradeTabs';
import { MeProvider, useMe } from '@/components/Auth';

type Data = { grades: Grade[]; lessons: Lesson[]; games: Game[]; templates: Template[] };

/** Tất cả trò chơi đã soạn, chia theo khối lớp → Unit */
export default function GamesPage() {
  return <MeProvider><GamesByGrade /></MeProvider>;
}

function GamesByGrade() {
  const me = useMe();
  const { data, error, reload } = useLoad<Data>(async () => {
    const [grades, lessons, games, templates] = await Promise.all([
      must(sb.from('grades').select('*').order('sort_order').order('name')),
      must(sb.from('lessons').select('id,grade_id,unit,title,summary,topic_tags,published').order('unit')),
      must(sb.from('games').select('*').order('created_at')), // khách chỉ đọc được trò đang hiện (RLS); giáo viên thấy cả trò đang ẩn
      must(sb.from('game_templates').select('*').order('sort_order')),
    ]);
    return { grades, lessons, games, templates } as Data;
  }, []);
  const [khoi, setKhoi] = useGradeParam();
  const [tpl, setTpl] = useState('');
  const [q, setQ] = useState('');
  const [rules, setRules] = useState<Game | null>(null);
  const [showHidden, setShowHidden] = useState(true);
  const [msg, setMsg] = useState('');

  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  const { grades, templates } = data;
  const lessonById = new Map(data.lessons.map(l => [l.id, l]));
  // chỉ trò chơi của bài đang hiện (bài ẩn thì khách không đọc được bài nên bỏ qua)
  const games = data.games.filter(g => lessonById.has(g.lesson_id) && (me ? showHidden || (g.published && lessonById.get(g.lesson_id)!.published) : g.published));
  const nHidden = me ? data.games.filter(g => lessonById.has(g.lesson_id) && !(g.published && lessonById.get(g.lesson_id)!.published)).length : 0;
  const togglePub = async (g: Game) => {
    const { error: e } = await sb.from('games').update({ published: !g.published }).eq('id', g.id);
    setMsg(e ? 'Không đổi được: ' + e.message : g.published ? `Đã ẩn “${g.title}” với học sinh.` : `Đã hiện “${g.title}” cho học sinh.`); reload();
  };
  const keyOf = (g: Game) => gradeKeyOf(lessonById.get(g.lesson_id)?.grade_id, grades);
  const hiddenOf = (g: Game) => !(g.published && lessonById.get(g.lesson_id)?.published);
  const tplName = (k: string) => templates.find(t => t.key === k)?.name || k;
  const fq = fold(q.trim());
  const match = (g: Game) => (!tpl || g.template_key === tpl) && (!fq || fold(`${g.title} ${tplName(g.template_key)} ${lessonById.get(g.lesson_id)?.title} unit ${lessonById.get(g.lesson_id)?.unit}`).includes(fq));
  const shown = games.filter(g => (!khoi || keyOf(g) === khoi) && match(g));
  const count = (k: string) => games.filter(g => (!k || keyOf(g) === k) && match(g)).length;
  const groups = [...grades.map(g => ({ key: g.id, grade: g as Grade | null })), { key: 'none', grade: null }]
    .map(x => ({ ...x, games: shown.filter(g => keyOf(g) === x.key) })).filter(x => x.games.length);
  const usedTpl = [...new Set(games.map(g => g.template_key))];

  return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Trang chủ', href: '/' }, { label: 'Trò chơi' }]} title="Trò chơi" icon="play"
        sub="Các trò chơi đã soạn theo từng khối lớp và Unit. Bấm Chơi để chiếu lên màn hình." right={<Link className="btn ghost small" href="/mau"><Icon name="puzzle" size={15} />Mẫu trò chơi</Link>} />
      <GradeTabs grades={grades} count={count} value={khoi} onChange={setKhoi} />
      <div className="dm-tools">
        <label className="f">Tìm<input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Tên trò chơi, bài, Unit…" /></label>
        {me && nHidden > 0 && <label className="kt-switch small"><input type="checkbox" checked={showHidden} onChange={e => setShowHidden(e.target.checked)} /><span>Hiện cả {nHidden} trò đang ẩn với học sinh</span></label>}
        <label className="f">Mẫu trò chơi<select className="in" value={tpl} onChange={e => setTpl(e.target.value)}><option value="">Tất cả mẫu</option>{usedTpl.map(k => <option key={k} value={k}>{tplName(k)}</option>)}</select></label>
      </div>
      {msg && <Msg text={msg} kind={/Không/.test(msg) ? 'err' : 'ok'} />}
      {!groups.length && <p className="empty">{games.length ? 'Không có trò chơi nào khớp bộ lọc.' : 'Chưa có trò chơi nào.'}</p>}
      {groups.map(G => {
        const units = [...new Set(G.games.map(g => lessonById.get(g.lesson_id)!.unit))].sort((a, b) => a - b);
        return (
          <section key={G.key} className="gg-sec" style={G.grade ? { ['--gc' as string]: G.grade.color } : undefined}>
            {(!khoi || groups.length > 1) && (
              <div className="sec-title gg-head">
                <h2>{G.grade ? <Link href={`/k/${G.grade.id}`}><span className="gt-dot">{G.grade.short}</span>{G.grade.name}</Link> : 'Chưa xếp khối'}</h2>
                <span className="muted">{G.games.length} trò chơi</span>
              </div>
            )}
            {units.map(u => {
              const list = G.games.filter(g => lessonById.get(g.lesson_id)!.unit === u);
              const lessonsOfUnit = [...new Set(list.map(g => g.lesson_id))];
              return (
                <div key={u} className="gg-unit">
                  <h3 className="gg-unit-h">Unit {u}{lessonsOfUnit.map(lid => <Link key={lid} href={`/b/${lid}`} className="gg-lesson">{lessonById.get(lid)!.title}</Link>)}</h3>
                  <div className="grid wide">
                    {list.map(g => (
                      <div key={g.id} className={'game-card' + (hiddenOf(g) ? ' gg-hidden' : '')}>
                        <div className="head"><GameBadge tpl={g.template_key} /><div><h3>{g.title}</h3><span className="small muted">{tplName(g.template_key)}{hiddenOf(g) && <span className="chip warn gg-hid">{g.published ? 'Bài học đang ẩn' : 'Đang ẩn với học sinh'}</span>}</span></div>{g.is_favorite && <span className="star" aria-label="Yêu thích">★</span>}</div>
                        <span className="row small muted">{g.players && <span className="chip">{g.players}</span>}{g.duration && <span className="chip">{g.duration}</span>}</span>
                        <div className="row">
                          <Link className="btn" href={`/play/${g.id}`}><Icon name="play" size={16} />Chơi</Link>
                          <button className="btn ghost" onClick={() => setRules(g)}>Luật chơi</button>
                          {me?.canEdit(g.owner_id) && <Link className="btn ghost" href={`/soan/bai/${g.lesson_id}/tro-choi/${g.id}`}><Icon name="edit" size={15} />Sửa</Link>}
                          {me?.canEdit(g.owner_id) && <button className="btn ghost" onClick={() => togglePub(g)} title={g.published ? 'Ẩn trò này với học sinh' : 'Hiện trò này cho học sinh'}><Icon name={g.published ? 'eyeoff' : 'eye'} size={15} />{g.published ? 'Ẩn' : 'Hiện'}</button>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
      <RulesDialog game={rules} template={templates.find(t => t.key === rules?.template_key)} open={!!rules} onClose={() => setRules(null)} />
    </main>
  );
}
