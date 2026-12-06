-- 015 · Kho game: thêm 4 mẫu trò chơi Ô chữ, Nối từ, Bắn bóng, Wordwall. Chạy lại nhiều lần vẫn an toàn.
insert into public.game_templates (key, name, description, default_rules, content_source, content_kinds, min_items, teams_min, teams_max, sort_order) values
('crossword', 'Ô chữ', 'Ô chữ tự xếp từ từ vựng của bài: gợi ý là nghĩa tiếng Việt, các đội lần lượt điền từ tiếng Anh.',
 array['Ô chữ có tối đa 12 từ. Các đội lần lượt chọn một gợi ý (hàng ngang hoặc hàng dọc) và gõ từ tiếng Anh.','Đúng: +100 điểm, chữ hiện lên ô chữ bằng màu của đội. Sai: sang lượt đội sau.','Mở 1 chữ để gợi ý: mỗi chữ mở trừ 25 điểm của câu đó (tối thiểu 50).','Giải hết ô chữ: đội nhiều điểm nhất thắng.'],
 'vocab', array[]::text[], 5, 2, 4, 20),
('connect', 'Nối từ', 'Kéo nối từ tiếng Anh với nghĩa (hoặc hình) đúng; mỗi vòng 6 cặp, các đội lần lượt chơi.',
 array['Mỗi vòng có tối đa 6 cặp, giao cho một đội.','Kéo từ chấm bên trái sang nghĩa bên phải (hoặc bấm từ rồi bấm nghĩa). Bấm lại từ đã nối để nối lại.','Nối xong bấm Kiểm tra: mỗi cặp đúng +50 điểm; đáp án đúng hiện bằng nét đứt.','Hết các vòng: đội nhiều điểm nhất thắng.'],
 'vocab', array[]::text[], 4, 2, 4, 21),
('bubble', 'Bắn bóng', 'Câu trắc nghiệm A–D: bốn quả bóng trôi trong sân, đội tới lượt bắn vào quả bóng có đáp án đúng.',
 array['Mỗi câu hiện 4 quả bóng A–D trôi trong sân. Đội tới lượt bấm vào một quả (hoặc phím A–D) để bắn.','Trúng đáp án đúng: nhận điểm của câu (100–300). Bắn sai: bóng vỡ, đội tiếp theo được bắn.','Hết giờ hoặc tất cả các đội bắn sai: hiện đáp án, sang câu sau.','Hết câu hỏi: đội nhiều điểm nhất thắng.'],
 'questions', array['mcq'], 5, 2, 4, 22),
('wordwall', 'Wordwall', 'Nhúng một hoạt động có sẵn trên wordwall.net vào bài học: dán mã nhúng là chơi được ngay trên máy chiếu và điện thoại.',
 array['Giáo viên tạo hoạt động trên wordwall.net, bấm Share → Embed → IFrame → Copy.','Trong bài: Tạo trò chơi → chọn Wordwall → dán mã nhúng → Lưu.','Kết quả chơi do Wordwall ghi nhận; app không chấm điểm trò này.'],
 'questions', array[]::text[], 0, 0, 0, 23)
on conflict (key) do update set name = excluded.name, description = excluded.description, default_rules = excluded.default_rules,
  content_source = excluded.content_source, content_kinds = excluded.content_kinds, min_items = excluded.min_items,
  teams_min = excluded.teams_min, teams_max = excluded.teams_max, sort_order = excluded.sort_order;
