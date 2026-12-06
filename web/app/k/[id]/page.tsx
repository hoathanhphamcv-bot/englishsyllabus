'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { unitNames } from '@/lib/units';
import type { Grade, Lesson } from '@/lib/types';
import { Loading, Msg, NotConfigured } from '@/components/ui';
import { Icon } from '@/components/Icon';

export default function GradePage() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useLoad(async () => {
    const [grade, lessons, games, tests] = await Promise.all([
      must(sb.from('grades').select('*').eq('id', id).maybeSingle()),
      must(sb.from('lessons').select('id,grade_id,unit,title,summary,topic_tags,published').eq('grade_id', id).eq('published', true).order('unit')),
      must(sb.from('games').select('lesson_id').eq('published', true)),
      sb.from('tests').select('id,title,subtitle,unit').eq('grade_id', id).eq('is_open', true).order('unit').then(r => (r.error ? [] : r.data || [])),
    ]);
    return { grade: grade as Grade | null, lessons: lessons as Lesson[], games: games as { lesson_id: string }[], tests: tests as { id: string; title: string; subtitle: string; unit: number | null }[] };
  }, [id]);
  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  const { grade, lessons, games, tests } = data;
  const nGames = games.filter(g => lessons.some(l => l.id === g.lesson_id)).length;
  if (!grade) return <main className="wrap page"><p className="empty">Không tìm thấy khối lớp này. <Link href="/">Về trang chủ</Link></p></main>;

  const count = (lid: string) => games.filter(g => g.lesson_id === lid).length;
  const names = unitNames(grade.curriculum, grade.short);
  // Sách có sẵn danh sách Unit: hiện đủ, Unit chưa soạn ghi “Sắp có”
  const units = names
    ? names.map((t, i) => ({ unit: i + 1, title: t, lessons: lessons.filter(l => l.unit === i + 1) }))
    : [...new Set(lessons.map(l => l.unit))].map(u => ({ unit: u, title: '', lessons: lessons.filter(l => l.unit === u) }));
  const extra = names ? lessons.filter(l => l.unit > names.length) : [];

  return (
    <main className="wrap page" style={{ ['--gc' as string]: grade.color }}>
      <div className="crumbs"><Link href="/">Trang chủ</Link><span>›</span><span>{grade.name}</span></div>
      <div className="row" style={{ marginBottom: 18 }}>
        <span className="grade-badge">{grade.short || grade.name.slice(0, 2)}</span>
        <div><h1 style={{ margin: 0 }}>{grade.name}</h1><span className="muted">{grade.curriculum && `${grade.curriculum} · `}{lessons.length} bài đã soạn</span></div>
      </div>
      <div className="row gg-quick">
        <Link className="btn ghost" href={`/tro-choi?khoi=${grade.id}`}><Icon name="play" size={16} />Trò chơi của {grade.name} ({nGames})</Link>
        <Link className="btn ghost" href={`/kiem-tra?khoi=${grade.id}`}><Icon name="exam" size={16} />Bài kiểm tra của {grade.name} ({tests.length})</Link>
      </div>
      {!units.length && !extra.length && <p className="empty">Khối này chưa có bài nào.</p>}
      <div className="grid">
        {units.flatMap(u => u.lessons.length
          ? u.lessons.map(l => (
            <Link key={l.id} href={`/b/${l.id}`} className="unit-card on">
              <span className="num">{l.unit}</span><h3>{l.title}</h3>
              <span className="small muted">{count(l.id) ? `${count(l.id)} trò chơi` : 'Chưa có trò chơi'}</span>
            </Link>))
          : [<div key={'u' + u.unit} className="unit-card"><span className="num">{u.unit}</span><h3>{u.title}</h3><span className="small muted">Sắp có</span></div>])}
        {extra.map(l => <Link key={l.id} href={`/b/${l.id}`} className="unit-card on"><span className="num">{l.unit}</span><h3>{l.title}</h3></Link>)}
      </div>
    </main>
  );
}
