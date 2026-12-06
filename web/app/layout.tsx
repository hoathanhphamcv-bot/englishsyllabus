import type { Metadata } from 'next';
import './globals.css';
import Nav from '@/components/Nav';
import Sidebar from '@/components/Sidebar';

export const metadata: Metadata = { title: 'English Syllabus', description: 'Kho trò chơi tiếng Anh theo khối lớp và bài học' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Nunito:wght@500;600;700;800;900&family=Be+Vietnam+Pro:wght@400;600;700&display=swap" rel="stylesheet" />
        {/* đặt trạng thái menu dọc trước khi vẽ trang để không bị giật */}
        <script dangerouslySetInnerHTML={{ __html: "try{var p=location.pathname;document.documentElement.dataset.side=/^\\/(play|day|luyen|in\\/|kiem-tra\\/)/.test(p)?'none':(localStorage.getItem('side-collapsed')==='1'?'mini':'full')}catch(e){}" }} />
      </head>
      <body>
        <Sidebar />
        <Nav />
        {children}
      </body>
    </html>
  );
}
