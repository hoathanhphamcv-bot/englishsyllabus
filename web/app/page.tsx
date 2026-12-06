'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { fold, fmtDate } from '@/lib/util';
import type { Game, Grade, Lesson, Session, Template } from '@/lib/types';
import { Loading, Msg, NotConfigured, RulesDialog } from '@/components/ui';
import { GameBadge, Icon } from '@/components/Icon';
import { HeroArt } from '@/components/HeroArt';

type Data = { grades: Grade[]; lessons: Lesson[]; games: Game[]; templates: Template[]; sessions: Session[] };

export default function Home() {
  const { data, error } = useLoad<Data>(async () => {
    const [grades, lessons, games, templates, sessions] = await Promise.all([
      must(sb.from('grades').select('*').order('sort_order').order('name')),
      must(sb.from('lessons').select('id,grade_id,unit,title,summary,topic_tags,published').eq('published', true).order('unit')),
      must(sb.from('games').select('*').eq('published', true)),
      must(sb.from('game_templates').select('*').order('sort_order')),
      must(sb.from('game_sessions').select('*').order('played_at', { ascending: false }).limit(6)),
    ]);
    return { grades, lessons, games, templates, sessions } as Data;
  }, []);
  const [q, setQ] = useState('');
  const [vocabHits, setVocabHits] = useState<{ lesson_id: string; word: string }[]>([]);
  const [rules, setRules] = useState<Game | null>(null);

  // Tìm cả trong từ vựng (trên máy chủ) khi gõ từ 2 ký tự
  useEffect(() => {
    const t = q.trim(); if (t.length < 2 || !configured) { setVocabHits([]); return; }
    const id = setTimeout(async () => {
      const { data: v } = await sb.from('vocab_items').select('lesson_id,word').ilike('word', `%${t.replace(/[%_]/g, '')}%`).limit(30);
      setVocabHits(v || []);
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><Msg text={'Không tải được dữ liệu: ' + error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;

  const { grades, lessons, games, templates, sessions } = data;
  const lessonById = new Map(lessons.map(l => [l.id, l]));
  const gradeById = new Map(grades.map(g => [g.id, g]));
  const tplName = (k: string) => templates.find(t => t.key === k)?.name || k;
  const fq = fold(q.trim());
  const lessonHits = fq ? lessons.filter(l => fold([l.title, l.summary, (l.topic_tags || []).join(' '), `unit ${l.unit}`, gradeById.get(l.grade_id || '')?.name].join(' ')).includes(fq) || vocabHits.some(v => v.lesson_id === l.id)) : [];
  const gameHits = fq ? games.filter(g => fold(g.title + ' ' + tplName(g.template_key)).includes(fq)) : [];
  const favs = games.filter(g => g.is_favorite && lessonById.has(g.lesson_id));
  const label = (lid: string | null) => { const l = lid ? lessonById.get(lid) : null; const g = l && gradeById.get(l.grade_id || ''); return l ? `${g?.name || ''} · Unit ${l.unit}` : '—'; };

  return (
    <main>
      <section className="hero">
        <HeroArt />
        <div className="wrap">
          <h1>Kho trò chơi <em>tiếng Anh</em></h1>
          <p>Chọn khối lớp → bài học → trò chơi, chiếu lên màn hình và chơi theo đội. Mọi câu hỏi đều là trắc nghiệm A–D.</p>
          <div className="search">
            <Icon name="sparkle" />
            <input className="in" type="search" aria-label="Tìm bài, chủ đề, từ vựng hoặc trò chơi" value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm bài, chủ đề, từ vựng… ví dụ: Tet, Unit 5, longevity" />
          </div>
        </div>
      </section>

      <div className="wrap page stack" style={{ gap: 32 }}>
        {fq ? (
          <section>
            <div className="sec-title"><h2>Kết quả tìm kiếm</h2></div>
            {!lessonHits.length && !gameHits.length && <p className="empty">Không tìm thấy kết quả. Thử từ khóa khác nhé.</p>}
            <div className="grid wide">
              {lessonHits.map(l => {
                const g = gradeById.get(l.grade_id || ''); const words = vocabHits.filter(v => v.lesson_id === l.id).map(v => v.word);
                return <Link key={l.id} href={`/b/${l.id}`} className="unit-card on" style={{ ['--gc' as string]: g?.color }}>
                  <span className="chip g" style={{ justifySelf: 'start' }}>{g?.name} · Unit {l.unit}</span>
                  <h3>{l.title}</h3>{words.length > 0 && <span className="small muted">Có từ: {words.slice(0, 4).join(', ')}</span>}
                </Link>;
              })}
              {gameHits.map(g => <Link key={g.id} href={`/b/${g.lesson_id}`} className="game-card" style={{ textDecoration: 'none' }}>
                <div className="head"><GameBadge tpl={g.template_key} /><div><h3>{g.title}</h3><span className="small muted">{tplName(g.template_key)} · {label(g.lesson_id)}</span></div></div>
              </Link>)}
            </div>
          </section>
        ) : <>
          <section>
            <div className="sec-title"><h2>Khối lớp</h2></div>
            {!grades.length ? <p className="empty">Chưa có khối lớp nào. Vào Soạn bài → Khối lớp để tạo.</p> :
              <div className="grid">
                {grades.map(g => {
                  const ls = lessons.filter(l => l.grade_id === g.id); const ng = games.filter(x => ls.some(l => l.id === x.lesson_id)).length;
                  return <Link key={g.id} href={`/k/${g.id}`} className="grade-card" style={{ ['--gc' as string]: g.color }}>
                    <span className="grade-badge">{g.short || g.name.slice(0, 2)}</span>
                    <span><h3>{g.name}</h3><span className="small muted">{g.curriculum && `${g.curriculum} · `}{ls.length} bài · {ng} trò chơi</span></span>
                  </Link>;
                })}
              </div>}
          </section>

          {favs.length > 0 && <section>
            <div className="sec-title"><h2>Trò chơi yêu thích</h2></div>
            <div className="grid wide">
              {favs.map(g => <div key={g.id} className="game-card">
                <div className="head"><GameBadge tpl={g.template_key} /><div><h3>{g.title}</h3><span className="small muted">{tplName(g.template_key)} · {label(g.lesson_id)}</span></div><span className="star" aria-label="Yêu thích">★</span></div>
                <span className="row small muted"><span className="chip">{g.players}</span><span className="chip">{g.duration}</span></span>
                <div className="row"><Link className="btn" href={`/play/${g.id}`}><Icon name="play" size={16} />Chơi</Link><button className="btn ghost" onClick={() => setRules(g)}>Luật chơi</button></div>
              </div>)}
            </div>
          </section>}

          {sessions.length > 0 && <section>
            <div className="sec-title"><h2>Trận đấu gần đây</h2></div>
            <div className="scroll"><table className="t">
              <thead><tr><th>Thời gian</th><th>Lớp</th><th>Bài</th><th>Tỉ số</th></tr></thead>
              <tbody>{sessions.map(s => <tr key={s.id}><td>{fmtDate(s.played_at)}</td><td>{s.class_name || '—'}</td><td>{label(s.lesson_id)}</td>
                <td>{(s.teams || []).map(t => `${t.name} ${t.score}`).join(' – ')}</td></tr>)}</tbody>
            </table></div>
          </section>}
        </>}
      </div>
      <RulesDialog game={rules} template={templates.find(t => t.key === rules?.template_key)} open={!!rules} onClose={() => setRules(null)} />
    </main>
  );
}
