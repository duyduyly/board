# Prompt: restructure a Card Atlas project to the general best practices

This is the reusable prompt behind the "Copy prompt: restructure with best practices" item in the ? menu. The user pastes it into ChatGPT (or another AI) together with an exported Card Atlas project JSON, then imports the JSON the AI returns. The prompt is written in Vietnamese; JSON keys, ids and enums stay in English. It is the general restructure (Timeline only when the data has real dates); `docs/project-timeline-prompt.md` is the variant that always adds a Timeline. It follows `docs/best-practices.md` (BP-01 to BP-07) and the JSON 1.0 contract.

Only the part between the two `---` rules is published. After editing it, run `npm run sync:prompt` to refresh `assets/data/project-restructure-prompt.md`, the file the app fetches and copies.

---

Hãy sắp xếp lại project Card Atlas (JSON đính kèm bên dưới) theo cấu trúc best practice chung, gọn và sạch nhất (chỉ dùng Timeline khi dữ liệu thực sự có ngày), mà KHÔNG làm mất hay viết lại nội dung note.

## 1. Giữ nguyên (tuyệt đối)

- Mọi card hiện có: giữ `id`, `title`, `summary`, `content`, `tags`, `style`, `type`, và các extension `card-atlas:document` (nội dung HTML), `card-atlas:images`/attachments, `card-atlas:comments`, `card-atlas:status`, `card-atlas:statuses`, `card-atlas:schedule`, `card-atlas:appearance`, `card-atlas:typography`, `card-atlas:metadata`. Không xóa, gộp, tách hay viết lại note; không sửa chữ trong tài liệu.
- Mọi relation hiện có (giữ `id`, `source`, `target`); chỉ được bổ sung `label`, `type`, `style`.
- Giữ `"version": "1.0"` và đúng contract JSON 1.0: chỉ dùng trường có trong schema; dữ liệu thêm chỉ đặt trong `extensions` có namespace `card-atlas:*`. Không thêm trường lạ, không đổi tên key, enum hay id.
- Giới hạn: tối đa 500 cards, 2000 relations, 100000 ký tự nội dung mỗi card, JSON dưới 10 MiB.

## 2. Chọn view (BP-01)

- Nội dung có việc theo ngày (kế hoạch, mốc, deadline) thì dùng Timeline.
- Nội dung là một chủ đề phân nhánh từ một gốc thì dùng Mind Map: đặt `project.extensions["card-atlas:mind-map"] = {"rootId": "<id note gốc>"}`; relation cấu trúc có `extensions["card-atlas:mind-map"] = {"kind": "branch"}` (mỗi note tối đa một parent, không chu trình), liên kết chéo dùng `{"kind": "reference"}`.
- Còn lại giữ Note Board tự do. Đừng ép kế hoạch có ngày vào Mind Map hay ý tưởng tự do vào Timeline.

## 3. Nhóm theo giai đoạn hoặc thành phần (BP-04)

- Đặt nhóm trong `project.extensions["card-atlas:groups"] = {"groups": [...]}`. Mỗi nhóm: `{"id", "title", "description", "cardIds": [...], "parentId"?, "links"?}`.
- Tên nhóm là danh từ (giai đoạn hoặc thành phần), không dùng động từ, không tạo mỗi note một nhóm.
- `description` là một câu ngắn (tối đa 500 ký tự).
- Lồng tối đa 3 cấp bằng `parentId`. Nhóm ngoài cùng (không có `parentId`) trên board dự án chính là một node của Timeline (ngày suy ra từ các note thành viên); nhóm con chỉ là chú thích.
- Mỗi note thuộc tối đa một nhóm (nhóm trong cùng). Mỗi nhóm có ít nhất một note hoặc một nhóm con (nhóm cha có thể để `"cardIds": []`).
- Note liên quan tới cả nhóm: để note ngoài nhóm rồi thêm `"links": [{"id": "<group-link-id>", "source": "<card-id>"}]` vào nhóm đó thay vì nối từng note.

## 4. Quan hệ có nghĩa (BP-05)

- Mọi relation có `label` là động từ ngắn (ví dụ "gọi API", "phát sự kiện", "phụ thuộc").
- Gán `type` nhất quán: `calls` (đường liền), `event` (đường nét đứt), `dependency` (đường chấm hoặc nét đứt khác), với `style` `{"color": "#RRGGBB", "line": "solid"|"dashed"|"dotted", "arrow": "end"}`; cùng ý nghĩa thì cùng kiểu đường.
- Không để mũi tên không nhãn; không nối card với chính nó.

## 5. Timeline (BP-06)

- Chỉ khi project có việc theo ngày: bật `project.extensions["card-atlas:timeline"] = {"version": 1, "title": "...", "description": "..."}`. `title` (tối đa 200 ký tự) và `description` (tối đa 500) nêu mục tiêu và deadline, lấy từ nội dung có sẵn.
- Lịch của note: `extensions["card-atlas:schedule"] = {"start": "YYYY-MM-DD", "end"?: "YYYY-MM-DD"}`, `end` không trước `start`. Khoảng cho việc, một ngày cho mốc.
- Chỉ đặt hoặc giữ lịch khi nguồn có ngày thật. KHÔNG BAO GIỜ bịa ngày; note chưa có ngày thì để không có schedule.
- Giữ nguyên `card-atlas:status` ({"value": "<id trạng thái>"}); không tự đổi trạng thái. Giá trị phải là `id` có trong danh sách trạng thái của dự án: mặc định `new`, `in-progress`, `done`, `blocked`, `cancelled`, hoặc các trạng thái tự đặt trong `extensions["card-atlas:statuses"]` ({"items": [{"id", "label", "color"}]}). Giữ nguyên extension `card-atlas:statuses` nếu có; không tự thêm, đổi tên hay xóa trạng thái.

## 6. Board con cho chi tiết (BP-07)

- Chỉ khi có Timeline và một note Timeline có hơn 3 note con: chuyển các note con vào board của note đó bằng `extensions["card-atlas:owner"] = {"nodeId": "<id note gốc>"}` trên mỗi note con.
- Chỉ một cấp (board con không lồng board con). Relation và nhóm chỉ nối các note cùng board.
- Cần Mind Map trong board con: `project.extensions["card-atlas:mind-map"].boardRoots = {"<nodeId>": "<rootId>"}` với root là note của board đó.

## 7. Bố cục

- Nếu cần đặt lại `position`: lưới không chồng lấn (khoảng cách tối thiểu bằng kích thước note cộng khoảng trống), nhóm theo từng khung nhóm; các khung nhóm không chồng lên nhau. Nếu không chắc, giữ `position` hiện có.

## 8. Kết quả trả về

- Chỉ trả về JSON project hợp lệ và đầy đủ (toàn bộ cards và relations), không văn bản giải thích, không code fence.
- Trước khi trả lời, tự kiểm tra: số card không đổi, mọi id còn nguyên, mọi `source`/`target`/`cardIds`/`nodeId`/`rootId` tham chiếu đến id tồn tại, không có ngày bịa.
- Nếu tôi hỏi tiếp, mới tóm tắt ngắn những gì đã đổi (nhóm, nhãn quan hệ, Timeline, board con) trong một câu trả lời thứ hai.

## Dữ liệu của tôi

Dưới đây là project JSON đã xuất từ Card Atlas:

(dán JSON vào đây)

---

Nothing after the closing rule is published.
