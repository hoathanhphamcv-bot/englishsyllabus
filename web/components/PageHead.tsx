'use client';
import Link from 'next/link';
import { Icon } from './Icon';

export type Crumb = { label: string; href?: string };

/** Đầu trang gọn dùng chung: đường dẫn nhỏ + tiêu đề vừa + mô tả ngắn + nút bên phải + (tuỳ chọn) hàng tab gạch chân */
export function PageHead({ crumbs, title, icon, sub, right, tabs, tone }: {
  crumbs: Crumb[]; title: React.ReactNode; icon?: string; sub?: React.ReactNode; right?: React.ReactNode; tabs?: React.ReactNode; tone?: string;
}) {
  return (
    <header className={'ph no-print' + (tabs ? '' : ' ph-solo')} style={tone ? { ['--ph-tone' as string]: tone } : undefined}>
      <div className="ph-row">
        <div className="ph-left">
          <nav className="ph-crumb" aria-label="Đường dẫn">
            {crumbs.map((c, i) => (
              <span key={i} className="ph-crumb-i">
                {i > 0 && <span className="ph-sep" aria-hidden="true">›</span>}
                {c.href && i < crumbs.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c.label}</span>}
              </span>
            ))}
          </nav>
          <h1 className="ph-title">{icon && <i><Icon name={icon} size={18} /></i>}<span>{title}</span></h1>
          {sub && <p className="ph-sub">{sub}</p>}
        </div>
        {right && <div className="ph-actions">{right}</div>}
      </div>
      {tabs && <nav className="ph-tabs" aria-label="Mục trong trang">{tabs}</nav>}
    </header>
  );
}

/** Một tab trong hàng tab của PageHead (link hoặc nút) */
export function PhTab({ on, href, onClick, icon, children, tone }: { on?: boolean; href?: string; onClick?: () => void; icon?: string; children: React.ReactNode; tone?: string }) {
  const style = tone ? { ['--tc' as string]: tone } : undefined;
  const inner = <>{icon && <Icon name={icon} size={17} />}{children}</>;
  return href
    ? <Link href={href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} style={style}>{inner}</Link>
    : <button type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={onClick} style={style}>{inner}</button>;
}
