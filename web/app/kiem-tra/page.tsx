'use client';
import Link from 'next/link';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { countAsked, settingsOf, type Test } from '@/lib/kiemtra';
import { Loading, Msg, NotConfigured } from '@/components/ui';
import { Icon } from '@/components/Icon';

export default function TestList() {
  const { data, error } = useLoad(async () => (await must(sb.from('tests').select('*').eq('is_open', true).order('created_at', { ascending: false }))) as Test[], []);
  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  return (
    <main className="wrap page">
      <p className="eyebrow">Dành cho học sinh</p>
      <h1>Bài <em>kiểm tra</em></h1>
      <p className="muted" style={{ maxWidth: 680, margin: '6px 0 0' }}>Chọn bài thầy cô giao, nhập tên và lớp rồi làm lần lượt từng phần. Làm xong em xem được điểm và bảng xếp hạng.</p>
      {error && <Msg text={error} kind="err" />}
      {!data ? <Loading /> : !data.length ? <p className="card muted" style={{ marginTop: 22 }}>Hiện chưa có bài kiểm tra nào đang mở.</p> : (
        <div className="tpl-grid">
          {data.map(t => (
            <article key={t.id} className="tpl-card kt-listcard">
              <div className="tpl-top">
                {t.cover_url ? <img className="kt-thumb" src={t.cover_url} alt="" /> : <span className="gbadge t-quiz"><Icon name="check" size={22} /></span>}
                <div className="tpl-name"><h3>{t.title}</h3></div>
              </div>
              {t.subtitle && <p className="eyebrow" style={{ margin: 0 }}>{t.subtitle}</p>}
              {t.intro && <p className="tpl-desc">{t.intro}</p>}
              <ul className="tpl-meta">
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
      )}
    </main>
  );
}
