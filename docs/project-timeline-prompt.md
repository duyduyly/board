# Prompt: restructure a Card Atlas project to the best practices with a Timeline

This is the reusable prompt behind the "Copy prompt: restructure with a Timeline" item in the ? menu. The user pastes it into ChatGPT (or another AI) together with an exported Card Atlas project JSON, then imports the JSON the AI returns. Unlike `docs/project-restructure-prompt.md` (Timeline only when the data has real dates), this variant always enables the Timeline and organises the notes into outermost phase groups; it never invents dates, so undated notes stay unscheduled and the user sets dates later with the calendar button. The prompt is written in Vietnamese; JSON keys, ids and enums stay in English. It follows `docs/best-practices.md` (BP-01 to BP-07) and the JSON 1.0 contract.

Only the part between the two `---` rules is published. After editing it, run `npm run sync:prompt` to refresh `assets/data/project-timeline-prompt.md`, the file the app fetches and copies.

---

Hãy sắp xếp lại project Card Atlas (JSON đính kèm bên dưới) theo cấu trúc best practice VÀ luôn có Timeline, mà KHÔNG làm mất hay viết lại nội dung note.

## 1. Giữ nguyên (tuyệt đối)

- Mọi card hiện có: giữ `id`, `title`, `summary`, `content`, `tags`, `style`, `type`, và các extension `card-atlas:document` (nội dung HTML), `card-atlas:images`/attachments, `card-atlas:comments`, `card-atlas:status`, `card-atlas:statuses`, `card-atlas:schedule`, `card-atlas:appearance`, `card-atlas:typography`, `card-atlas:metadata`. Không xóa, gộp, tách hay viết lại note; không sửa chữ trong tài liệu.
- Mọi relation hiện có (giữ `id`, `source`, `target`); chỉ được bổ sung `label`, `type`, `style`.
- Giữ `"version": "1.0"` và đúng contract JSON 1.0: chỉ dùng trường có trong schema; dữ liệu thêm chỉ đặt trong `extensions` có namespace `card-atlas:*`. Không thêm trường lạ, không đổi tên key, enum hay id.
- Giới hạn: tối đa 500 cards, 2000 relations, 100000 ký tự nội dung mỗi card, JSON dưới 10 MiB.

## 2. Bật Timeline (luôn luôn)

- Luôn đặt `project.extensions["card-atlas:timeline"] = {"version": 1, "title": "...", "description": "..."}`.
- `title` (tối đa 200 ký tự) là mục tiêu của project. `description` (tối đa 500 ký tự) là mục tiêu cùng deadline hoặc phạm vi trong một đến hai câu, chỉ lấy từ nội dung có sẵn. Không bịa sự kiện hay con số; nếu không rõ thì viết mô tả trung tính về nội dung project.
- Timeline thay thế Mind Map cho project này: không bật `card-atlas:mind-map` trừ khi project đã có sẵn và các relation `branch` đang được dùng.

## 3. Giai đoạn là nhóm ngoài cùng (BP-04)

- Đặt nhóm trong `project.extensions["card-atlas:groups"] = {"groups": [...]}`. Mỗi nhóm: `{"id", "title", "description", "cardIds": [...], "parentId"?, "links"?}`.
- Chia các note của Timeline thành 2 đến 5 nhóm ngoài cùng (không có `parentId`), xếp theo thứ tự thời gian hoặc logic của công việc. Mỗi nhóm ngoài cùng là một giai đoạn và là MỘT NODE trên Timeline (không phải chip); các note bên trong là thành viên của node đó.
- Tên nhóm là danh từ (giai đoạn), không dùng động từ, không tạo mỗi note một nhóm. `description` là một câu ngắn (tối đa 500 ký tự).
- Nhóm con (`parentId`, tối đa 3 cấp) chỉ là chú thích bên trong giai đoạn, không phải node riêng trên Timeline.
- Mỗi note thuộc tối đa một nhóm (nhóm trong cùng). Mỗi nhóm có ít nhất một note hoặc một nhóm con (nhóm cha có thể để `"cardIds": []`).
- Note đóng khung giai đoạn từ bên ngoài (ví dụ một mục tiêu, chủ đề hoặc nhóm người phụ trách chung cho cả giai đoạn): để note NGOÀI nhóm và thêm `"links": [{"id": "<group-link-id>", "source": "<card-id>"}]` vào nhóm đó (mũi tên từ note vào nhóm). Note này trở thành chip lọc trên Timeline; nhóm không có note nào trỏ vào sẽ nằm dưới chip "Khác".
- Note gốc/tổng quan của project (board chính) và mọi note cấu trúc chỉ dùng để đóng khung: để NGOÀI mọi nhóm. Khi project có nhóm, Timeline vẫn hiện note nằm ngoài mọi nhóm như note thường dưới chip "Khác", trừ note cấu trúc: note có mũi tên nhóm trỏ vào nhóm (chip), note dẫn tới chip qua relation và con trực tiếp của chúng (ví dụ At Home → 01. Bedroom → nhóm) thì được ẩn. Vì vậy note cần nằm trong một node nhóm thì hãy cho vào nhóm ngoài cùng; note rời còn lại chỉ hiện như note lẻ.

## 4. Lịch (không bao giờ bịa)

- Ngày của node nhóm không được ghi riêng: Card Atlas tự suy ra từ lịch của các note thành viên (sớm nhất đến muộn nhất). Nhóm mà không note nào có ngày sẽ hiện ở "Chưa xếp lịch".
- Lịch của note: `extensions["card-atlas:schedule"] = {"start": "YYYY-MM-DD", "end"?: "YYYY-MM-DD"}`, `end` không trước `start`. Khoảng cho việc, một ngày cho mốc.
- Ngày thật có sẵn trong nguồn (schedule cũ, ngày trong tài liệu hoặc tiêu đề) thì chuyển thành `card-atlas:schedule`. KHÔNG BAO GIỜ bịa ngày: note chưa có ngày thì để không có schedule; chúng hiện ở mục "Chưa xếp lịch" và người dùng sẽ đặt ngày sau bằng nút lịch.
- Giữ nguyên `card-atlas:status` ({"value": "<id trạng thái>"}); không tự đổi trạng thái. Giá trị phải là `id` có trong danh sách trạng thái của dự án: mặc định `new`, `in-progress`, `done`, `blocked`, `cancelled`, hoặc các trạng thái tự đặt trong `extensions["card-atlas:statuses"]` ({"items": [{"id", "label", "color"}]}). Giữ nguyên extension `card-atlas:statuses` nếu có; không tự thêm, đổi tên hay xóa trạng thái.

## 5. Quan hệ có nghĩa (BP-05)

- Mọi relation có `label` là động từ ngắn (ví dụ "gọi API", "phụ thuộc", "dẫn tới").
- Gán `type` nhất quán: `calls` (đường liền), `event` (đường nét đứt), `dependency` (đường chấm hoặc nét đứt khác), với `style` `{"color": "#RRGGBB", "line": "solid"|"dashed"|"dotted", "arrow": "end"}`.
- Không để mũi tên không nhãn; không nối card với chính nó.

## 6. Board con cho chi tiết (BP-07)

- Một note Timeline có hơn 3 note là bước con của nó: chuyển các note con vào board của note đó bằng `extensions["card-atlas:owner"] = {"nodeId": "<id note gốc>"}` trên mỗi note con.
- Chỉ một cấp (board con không lồng board con). Relation và nhóm chỉ nối các note cùng board. Note đã chuyển vào board con không nằm trong nhóm của board chính.
- Cần Mind Map trong board con: `project.extensions["card-atlas:mind-map"].boardRoots = {"<nodeId>": "<rootId>"}` với root là note của board đó.

## 7. Bố cục

- Đặt lại `position` theo từng khung nhóm: các khung giai đoạn xếp từ trái sang phải theo đúng thứ tự giai đoạn, không chồng lên nhau; trong mỗi khung, các note nằm trên lưới không chồng lấn (khoảng cách tối thiểu bằng kích thước note cộng khoảng trống). Note gốc/tổng quan nằm ngoài các khung.

## 8. Kết quả trả về

- Chỉ trả về JSON project hợp lệ và đầy đủ (toàn bộ cards và relations), không văn bản giải thích, không code fence.
- Trước khi trả lời, tự kiểm tra: số card không đổi, mọi id còn nguyên, mọi `source`/`target`/`cardIds`/`nodeId`/`rootId` tham chiếu đến id tồn tại, có 2 đến 5 nhóm ngoài cùng, không có ngày bịa.
- Nếu tôi hỏi tiếp, mới tóm tắt ngắn những gì đã đổi (Timeline, giai đoạn, lịch, nhãn quan hệ, board con) trong một câu trả lời thứ hai.

## Dữ liệu của tôi

Dưới đây là project JSON đã xuất từ Card Atlas:

(dán JSON vào đây)

---

Nothing after the closing rule is published.
