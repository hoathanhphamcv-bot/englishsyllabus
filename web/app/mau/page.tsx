'use client';
import { PageHead } from '@/components/PageHead';
import Link from 'next/link';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import type { Template } from '@/lib/types';
import { TEMPLATES } from '@/game/registry';
import { Loading, Msg } from '@/components/ui';
import { GameBadge, Icon } from '@/components/Icon';

const KIND: Record<string, string> = { mcq: 'trắc nghiệm', tf: 'đúng/sai', fill: 'điền từ', speak: 'thử thách nói' };

export default function TemplatesPage() {
  const { data, error } = useLoad(async () => {
    if (!configured) return Object.values(TEMPLATES).map((d, i) => ({ key: d.key, name: d.name, description: d.description || '', default_rules: d.rules || [], content_source: d.source, content_kinds: d.kinds || [], min_items: d.minItems, teams_min: d.teamsMin, teams_max: d.teamsMax, sort_order: i }) as Template);
    return (await must(sb.from('game_templates').select('*').order('sort_order')) as Template[]).filter(t => t.key !== 'html');
  }, []);
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Trang chủ', href: '/' }, { label: 'Mẫu trò chơi' }]} title="Mẫu trò chơi" icon="puzzle" tone="#d6336c"
        sub="Mỗi mẫu là một kiểu trò chơi với luật riêng. Khi soạn bài, chọn mẫu rồi lấy từ vựng hoặc câu hỏi của bài để tạo trò chơi. Bấm “Chơi thử” để xem với dữ liệu mẫu." />
      <div className="tpl-grid">
        {data.map(t => {
          const teams = t.teams_max ? (t.teams_min === t.teams_max ? `${t.teams_max} đội` : `${t.teams_min}–${t.teams_max} đội`) : 'Cả lớp';
          const src = t.content_source === 'vocab' ? 'Từ vựng' : 'Trắc nghiệm A–D';
          return (
            <article key={t.key} className={`tpl-card t-${t.key}`}>
              <div className="tpl-top">
                <GameBadge tpl={t.key} />
                <div className="tpl-name"><h3>{t.name}</h3>{!TEMPLATES[t.key] && <span className="chip">Chưa cài</span>}</div>
              </div>
              <p className="tpl-desc">{t.description}</p>
              <ul className="tpl-meta" aria-label="Thông tin mẫu">
                <li><Icon name="user" size={15} />{teams}</li>
                <li><Icon name={t.content_source === 'vocab' ? 'book' : 'quiz'} size={15} />{t.key === 'wordwall' ? 'Mã nhúng wordwall.net' : src}</li>
                {t.min_items > 0 && <li><Icon name="check" size={15} />Tối thiểu {t.min_items}</li>}
              </ul>
              {t.default_rules.length > 0 && <details className="tpl-rules">
                <summary>Luật chơi <span>({t.default_rules.length})</span></summary>
                <ol>{t.default_rules.map((r, i) => <li key={i}>{r}</li>)}</ol>
              </details>}
              {t.key === 'wordwall' && <p className="tpl-note small muted">Không có bản chơi thử: vào một bài → Tạo trò chơi → chọn Wordwall → dán mã nhúng.</p>}
              {TEMPLATES[t.key] && t.key !== 'wordwall' && <div className="tpl-acts">
                <Link className="btn" href={`/play/demo-${t.key}`}><Icon name="play" size={16} />Chơi thử</Link>
                <Link className="btn ghost" href={`/luyen/demo-${t.key}`}><Icon name="phone" size={16} />Tự luyện</Link>
              </div>}
            </article>);
        })}
      </div>
    </main>
  );
}
