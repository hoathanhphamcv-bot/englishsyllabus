'use client';
import { PageHead } from '@/components/PageHead';
import Link from 'next/link';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { countAsked, settingsOf, type Test } from '@/lib/kiemtra';
import type { Grade } from '@/lib/types';
import { Loading, Msg, NotConfigured } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { GradeTabs, gradeKeyOf, useGradeParam } from '@/components/GradeTabs';

export default function TestList() {
  const { data, error } = useLoad(async () => {
    const [tests, grades] = await Promise.all([
      must(sb.from('tests').select('*').eq('is_open', true).order('created_at', { ascending: false })),
      must(sb.from('grades').select('*').order('sort_order').order('name')),
    ]);
    return { tests: tests as Test[], grades: grades as Grade[] };
  }, []);
  const [khoi, setKhoi] = useGradeParam();
  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  const grades = data?.grades || [];
  const tests = data?.tests || [];
  const keyOf = (t: Test) => gradeKeyOf(t.grade_id, grades);
  const count = (k: string) => tests.filter(t => !k || keyOf(t) === k).length;
  const groups = [...grades.map(g => ({ key: g.id, grade: g as Grade | null })), { key: 'none', grade: null }]
    .map(x => ({ ...x, tests: tests.filter(t => keyOf(t) === x.key && (!khoi || khoi === x.key)) }))
    .filter(x => x.tests.length)
    .map(x => ({ ...x, tests: [...x.tests].sort((a, b) => (a.unit || 99) - (b.unit || 99)) }));

  return (
    <main className="wrap page">
      <PageHead crumbs={[{ label: 'Trang chủ', href: '/' }, { label: 'Kiểm tra' }]} title="Bài kiểm tra" icon="exam" tone="#b7791f"
        sub="Chọn khối lớp của em, chọn bài thầy cô giao, nhập tên và lớp rồi làm lần lượt từng phần. Làm xong em xem được điểm và bảng xếp hạng." />
      {error && <Msg text={error} kind="err" />}
      {!data ? <Loading /> : !tests.length ? <p className="card muted" style={{ marginTop: 22 }}>Hiện chưa có bài kiểm tra nào đang mở.</p> : (
        <>
          <div style={{ marginTop: 18 }}><GradeTabs grades={grades} count={count} value={khoi} onChange={setKhoi} /></div>
          {!groups.length && <p className="card muted" style={{ marginTop: 18 }}>Khối này chưa có bài kiểm tra nào đang mở.</p>}
          {groups.map(G => (
            <section key={G.key} className="gg-sec" style={G.grade ? { ['--gc' as string]: G.grade.color } : undefined}>
              {(!khoi || groups.length > 1) && <div className="sec-title gg-head"><h2>{G.grade ? <><span className="gt-dot">{G.grade.short}</span>{G.grade.name}</> : 'Bài kiểm tra khác'}</h2><span className="muted">{G.tests.length} bài</span></div>}
              <div className="tpl-grid">
                {G.tests.map(t => (
                  <article key={t.id} className="tpl-card kt-listcard">
                    <div className="tpl-top">
                      {t.cover_url ? <img className="kt-thumb" src={t.cover_url} alt="" /> : <span className="gbadge t-quiz"><Icon name="check" size={22} /></span>}
                      <div className="tpl-name"><h3>{t.title}</h3></div>
                    </div>
                    {(t.subtitle || t.unit) && <p className="eyebrow" style={{ margin: 0 }}>{t.subtitle || `Unit ${t.unit}`}</p>}
                    {t.intro && <p className="tpl-desc">{t.intro}</p>}
                    <ul className="tpl-meta">
                      {G.grade && <li><Icon name="gradcap" size={15} />{G.grade.name}{t.unit ? ` · Unit ${t.unit}` : ''}</li>}
                      <li><Icon name="book" size={15} />{t.sections.length} phần</li>
                      <li><Icon name="check" size={15} />{countAsked(t)} câu</li>
                      {settingsOf(t).minutes > 0 && <li><Icon name="clock" size={15} />{settingsOf(t).minutes} phút</li>}
                    </ul>
                    <div className="tpl-acts" style={{ gridTemplateColumns: '1fr' }}>
                      <Link className="btn" href={`/kiem-tra/${t.id}`}><Icon name="play" size={16} />Vào làm bài</Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  );
}
