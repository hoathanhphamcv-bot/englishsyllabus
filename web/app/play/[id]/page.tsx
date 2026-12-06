'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useLoad } from '@/lib/useLoad';
import { loadGame, saveSession } from '@/lib/gameData';
import { GameShell } from '@/game/core';
import { TEMPLATES } from '@/game/registry';
import { CookGame } from '@/game/cook/CookGame';
import { isWordwall } from '@/lib/wordwall';

export default function PlayPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useLoad(() => loadGame(id), [id]);

  if (error || data?.error) return <main className="wrap page"><p className="empty">{error || data?.error} <Link href="/">Về trang chủ</Link></p></main>;
  if (!data) return <main className="wrap page"><p className="muted">Đang tải trò chơi…</p></main>;
  if (data.key === 'wordwall') return isWordwall(data.settings.url) ? <HtmlGame url={data.settings.url!} title={data.title} back={data.back} />
    : <main className="wrap page"><p className="empty">Trò chơi Wordwall cần mã nhúng: vào bài → Tạo trò chơi → chọn Wordwall → dán mã nhúng. <Link href={data.back}>Quay lại</Link></p></main>;
  if (data.key === 'html' || data.settings.url) return <HtmlGame url={data.settings.url || ''} title={data.title} back={data.back} />;
  const game0 = data.game;
  if (data.key === 'cook') return <CookGame title={data.title} subtitle={data.subtitle} items={data.items} back={data.back} storeKey={'ck-' + (game0?.lesson_id || data.key)}
    onSave={game0 ? (teams, cls, tiles) => { void saveSession(game0, teams, cls, tiles); } : undefined} />;
  const def = TEMPLATES[data.key];
  if (!def) return <main className="wrap page"><p className="empty">Template “{data.key}” chưa được cài trong app.</p></main>;
  const game = data.game;
  return (
    <GameShell def={def} title={data.title} subtitle={data.subtitle} rules={data.rules} items={data.items} initial={data.settings} backHref={data.back}
      onSave={game ? (teams, cls, tiles) => saveSession(game, teams, cls, tiles) : undefined} />
  );
}

/** Trò chơi là một file HTML nguyên bản (đặt trong public/games) — mở toàn màn hình */
function HtmlGame({ url, title, back }: { url: string; title: string; back: string }) {
  if (!url) return <main className="wrap page"><p className="empty">Trò chơi này chưa có file. <Link href={back}>Về bài học</Link></p></main>;
  const full = () => { const el = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.(); };
  return (
    <div className="html-game">
      <div className="hg-bar"><Link href={back}>← Về bài học</Link><button onClick={full}>⛶ Toàn màn hình</button></div>
      <iframe src={url} title={title} allow="fullscreen; autoplay" allowFullScreen />
    </div>
  );
}
