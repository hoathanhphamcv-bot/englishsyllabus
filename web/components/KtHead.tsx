'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Test } from '@/lib/kiemtra';
import { Icon } from './Icon';

/** Thanh đầu trang quản lý một bài kiểm tra: tên, link cho học sinh, hai thẻ Soạn đề / Kết quả */
export function KtHead({ test, tab, right }: { test: Pick<Test, 'id' | 'title' | 'subtitle' | 'is_open'>; tab: 'de' | 'kq'; right?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(location.origin), []);
  const link = `${origin}/kiem-tra/${test.id}`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* bỏ qua */ } };
  return (
    <div className="kt-head">
      <Link href="/soan/kiem-tra" className="kt-back"><Icon name="prev" size={15} />Tất cả bài kiểm tra</Link>
      <div className="kt-head-row">
        <div>
          {test.subtitle && <p className="eyebrow" style={{ margin: 0 }}>{test.subtitle}</p>}
          <h1 style={{ margin: '2px 0 0' }}>{test.title || 'Bài kiểm tra'}</h1>
        </div>
        <div className="row">{right}</div>
      </div>
      <div className="kt-linkbar">
        <span className={'chip ' + (test.is_open ? 'ok' : 'warn')}>{test.is_open ? 'Đang mở' : 'Đã đóng'}</span>
        <span className="kt-link"><Icon name="share" size={15} /><code>{link}</code></span>
        <button className="btn ghost small" onClick={copy}><Icon name={copied ? 'check' : 'copy'} size={14} />{copied ? 'Đã chép' : 'Chép link học sinh'}</button>
        <a className="btn ghost small" href={`/kiem-tra/${test.id}`} target="_blank" rel="noreferrer"><Icon name="eye" size={14} />Xem như học sinh</a>
      </div>
      <nav className="kt-subtabs" aria-label="Quản lý bài kiểm tra">
        <Link href={`/soan/kiem-tra/${test.id}`} aria-current={tab === 'de' ? 'page' : undefined}><Icon name="edit" size={16} />Soạn đề</Link>
        <Link href={`/soan/kiem-tra/${test.id}/ket-qua`} aria-current={tab === 'kq' ? 'page' : undefined}><Icon name="quiz" size={16} />Kết quả</Link>
      </nav>
    </div>
  );
}
