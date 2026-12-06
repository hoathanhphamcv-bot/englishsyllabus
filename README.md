# English Game Hub – kho trò chơi tiếng Anh theo khối lớp

## Cấu trúc repo

| Thư mục | Nội dung |
|---|---|
| `web/` | **App mới**: Next.js. Khối lớp → Bài học → Trò chơi, khu soạn bài `/soan`, 6 mẫu trò chơi (đều trắc nghiệm A–D), giáo án + chế độ Dạy, in phiếu/giáo án/thẻ từ, tự luyện qua link/QR, ảnh/âm thanh từ vựng, AI gợi ý câu hỏi. Deploy bằng một project Vercel riêng (Root Directory = `web`). |
| `supabase/` | Các migration chạy lần lượt trong Supabase → SQL Editor: `schema.sql`, `002_phase1.sql` … `006_phase2.sql`. |
| gốc repo | Trang HTML cũ (`index.html`, `play/`, `admin/`), vẫn chạy ở english-eight-xi.vercel.app. |

## Trang chính của app mới

| Đường dẫn | Dùng để |
|---|---|
| `/b/<bài>` | Trang bài: trò chơi, giáo án, từ vựng, nút in và chia sẻ (giáo viên) |
| `/soan/bai/<bài>` | Soạn bài: thông tin, từ vựng (ảnh/âm thanh), câu hỏi (AI gợi ý, duyệt nháp), trò chơi, giáo án |
| `/soan/bai/<bài>/giao-an/<id>` | Soạn giáo án 5 bước (Warm-up → Presentation → Practice → Production → Wrap-up) |
| `/day/<giáo án>` | Chế độ Dạy trên máy chiếu: từng bước, đồng hồ đếm ngược, mở trò chơi trong bước |
| `/in/phieu/<bài>`, `/in/giao-an/<id>`, `/in/the/<bài>` | In phiếu trắc nghiệm (đề A/B + đáp án), giáo án, thẻ từ (A4, Lưu PDF) |
| `/luyen/<trò chơi>` | Học sinh tự luyện trên điện thoại (giáo viên bật trong nút Chia sẻ) |

## Biến môi trường cho Vercel (project app mới)

- `NEXT_PUBLIC_SUPABASE_URL` = `https://ulnqkmidonarmhcbgjnf.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` = Publishable key (Supabase → Project Settings → API Keys). Không dùng Secret key. Trên Vercel chọn kiểu **Config** (không phải Secret), rồi deploy lại để khóa được build vào code.
- `ANTHROPIC_API_KEY` (không bắt buộc) = khóa Claude API để bật “AI gợi ý câu hỏi”. Không có thì nút AI báo chưa bật.
- `ANTHROPIC_MODEL` (không bắt buộc) = tên model Claude muốn dùng; mặc định `claude-sonnet-4-5`.

Sau khi thêm hoặc đổi biến, bấm Redeploy để biến có hiệu lực.

## Thêm mẫu trò chơi mới

1. Viết `web/game/templates/<key>.tsx` (xuất một `TemplateDef` có `Board`).
2. Thêm vào `web/game/registry.ts`.
3. Thêm một dòng vào bảng `game_templates`.
