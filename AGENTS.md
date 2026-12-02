# Hướng dẫn agents cho Visual Card Graph Editor

## Quy trình lập kế hoạch và thực thi song song

- Với công việc triển khai nhiều bước, agent điều phối khảo sát yêu cầu, code và trạng thái trước khi sửa; lập kế hoạch có ID, mô tả, dependencies, khả năng chạy song song, files dự kiến, acceptance, tests và trạng thái. Biểu diễn đồ thị dependencies và xác định tài nguyên hoặc files có thể xung đột. Với sửa đổi nhỏ, điều chỉnh mức chi tiết cho phù hợp; không tự mở rộng phạm vi đã giao.
- Agent điều phối ưu tiên `gpt-6.1-sol` với reasoning `medium`; subagent thực hiện ưu tiên `gpt-6.1-terra` với reasoning `medium`. Cấu hình dự án đặt các giá trị mặc định trong `.codex/config.toml`; lựa chọn tường minh của người dùng, giới hạn nền tảng hoặc chính sách ưu tiên cao hơn vẫn có hiệu lực. Không khẳng định model đã đổi giữa lượt đang chạy.
- Chỉ giao song song các việc độc lập, với tối đa 3 subagent hoạt động đồng thời, không tính agent điều phối. Phân định chủ sở hữu files và tài nguyên; không cho hai worker sửa cùng file đồng thời. Ưu tiên worktree riêng khi an toàn, nhưng worktree mới không tự chứa thay đổi chưa commit: kiểm tra và bảo toàn trạng thái hiện có, không tự stash/reset/commit để tạo worktree. Nếu không cô lập được an toàn thì điều phối tuần tự; không vượt giới hạn môi trường. Chỉ agent điều phối cập nhật master checklist, các bản trích và tích hợp kết quả.
- Chỉ bắt đầu task phụ thuộc khi dependencies đã được kiểm chứng. Sau mỗi task, kiểm tra acceptance và chạy các tests/build/lint/typecheck phù hợp; nếu lỗi, tìm nguyên nhân, sửa và chạy lại tối đa 3 vòng. Nếu vẫn lỗi, ghi BLOCKED cùng bằng chứng và tiếp tục task độc lập khác. Không xóa, bỏ qua hoặc làm yếu test để lấy PASS; không đánh DONE khi chưa kiểm chứng. Tích hợp xong chạy regression liên quan, review correctness/security và mở lại task nếu phát hiện lỗi.
- Trong plan mới có thể dùng PENDING/RUNNING/DONE/BLOCKED; master `planning/implementation-checklist.csv` vẫn giữ 14 cột và trạng thái TODO/IN_PROGRESS/DONE/BLOCKED/BACKLOG hiện có (PENDING tương ứng TODO, RUNNING tương ứng IN_PROGRESS). BACKLOG ngoài phạm vi không tự trở thành công việc bắt buộc. Tuân thủ các quy tắc cập nhật CSV bên dưới.
- Bảo toàn thay đổi đang dở; không xóa tính năng, đổi nghiệp vụ ngoài yêu cầu, deploy hay sửa dữ liệu production khi chưa được phép. Không tự commit/push. Khi kết thúc báo số task hoàn tất/bị chặn, công việc song song, files, kết quả kiểm thử và rủi ro; chỉ báo PASS khi toàn bộ acceptance đã được xác minh.

## E047 — 02_big_change UI / Sổ tay chì

User chọn bản notebook và giao triển khai ngày 2026-10-30. Task và preview gốc ở
`wordspace/tasks/02_big_change UI/` (ignored, không force-add). Đọc
`planning/notebook-ui-plan.md` và evidence trước khi sửa. `assets/css/notebook.css`
là lớp presentation cuối cascade: giấy ngà/graphite/sage và dark charcoal, font viết
tay local cho heading; Markdown/forms/code giữ dễ đọc. Font/card appearance do JSON
chỉ định vẫn ưu tiên. Double contour chỉ decorative cho paper đủ điều kiện, không
rotate/filter/path ngẫu nhiên hay đổi geometry/hit/Fit. Palette SVG và pin local;
edge label/selection lấy màu theme, không đổi màu/route relation trong model.
Giữ shared overview measurement, pin/draft/Undo/vi-en/transparent/shapes và JSON1.0.
Không thêm dependency/backend/persistence, không tự commit/push.

## E020 — ChatGPT launcher đơn giản

User yêu cầu gỡ E019 ngày2026-10-16 vì phức tạp. Extension/bridge/ZIP/hướng dẫn cài đã loại khỏi scope hiện hành; không tự tích hợp lại. Giữ E018: mở cửa sổ ChatGPT riêng, hide/show phiên và link tab mới, vi/en; không API/backend hoặc tác động model/history/draft. Evidence E019 chỉ còn lịch sử, bị thay thế bởi E020.

## Mục tiêu và cấu trúc dự án

E043: toolbar chỉ giữ segmented Note Board/Mind (native buttons, aria-pressed xanh), bỏ top Format/Add/Connect/dropdown/Convert riêng; project tools và guide ở một nút ?. Palette thêm note, handles nối node. Mind chưa có root mở dialog Convert, Cancel/guard giữ view/draft; không hidden select để chạy test cũ. Cursor canvas là bút chì local, vàng/xanh theo view, đầu bút hotspot3,29; controls giữ cursor native. Đọc planning/toolbar-plan.md/evidence. Không tự commit/push scope mới.

E040/E041 user yêu cầu cuộn góc Note paper chỉ Note Board; Mind Map thiết kế riêng nhưng dùng chung card/Markdown, đường cong, nhấp đúp mở Detail. Convert từ JSON đang mở, chọn note gốc, outgoing BFS tạo cây; liên kết phụ/vòng giữ reference, note rời bố trí riêng. Một command/Undo giữ Note Board geometry/content và pin invariant; dùng shared radial layout/validator. Mind không render paper/curl/orthogonal/manual rails; dữ liệu route/corners cũ giữ nguyên cho Note Board. Đọc planning/note-curl-plan.md, mind-convert-plan.md và evidence. Không tự commit/push scope mới.

E035: user yêu cầu sidebar Format bên phải, modal giữ đọc/sửa Markdown. Đọc planning/inspector-plan.md/evidence. Dùng shared Detail Format/relation fields trong dock nonmodal, title/summary/type/tags editor trong dock. Toàn trang là action explicit trên phần tử hiện có: colors/typography/orthogonal auto mode/arrow style, skip pins/incident edges, atomic Undo/Fit activeview; không default mới/JSON session/dependency. Không append dialog open vào cùng parent vì làm mất top-layer modal. Không commit/push khi chưa được giao cho scope mới này.

E033 user giao Apply thànhcông đóngpopup vàtoastnhỏphíatrên, yêu cầucommitkhi xong (khôngpush). Đọc planning/apply-close-plan.md/evidence. Chỉ explicitDetailformsubmit đóngsauapplyDraftsuccess; primitiveapplyDraft giữ cho guard/navigation. Noopclose, invalid/Fit/pinnedfail giữdraft/modal khôngsuccess. Overview/dateCanvas giữclosevàthêmtoast; nestedoverviewchỉstagingkhôngtựcommitparent. Feedbacktopoptionkhôngđổi defaultbottom khác, giữfocus/inert/history/global locale/JSON. TestcontinuationphảimởlạinativeUI.

E032 user giao tự căn đường vuông + manual option, thay giới hạn no-auto của E030/E031 chỉ trong scope này. Đọc planning/auto-routing-plan.md/evidence. modes per-view auto/manual, legacymanual; auto results derived/cache, không JSONwaypoints/CSS, không tựlayoutcards. Batchskip pins/explicitmanual/manualcontrols; selector từngrelation vẫn cho bật auto giữ cấu hìnhmanualđểkhôiphục. Corneredit chuyểnmanual bằngcommand. Pure bounded obstacle router/outlineports/fanoutlanes, status khi không cólối hoặc hitbudget, không hứakhônggiao cắt mọi graph. Preserve pin invariant/Undo/roundtrip/inactiveview/global locale; khôngdependency/backend/commitpush.

E031 user làm rõ cần kéo góc vuông riêng để né card. Đọc planning/edge-corners-plan.md/evidence. corners per-view {axis,source:Point,target:Point} là control offsets±10000 tương đối endpointcenters, không đổi source/targetIDs; ưu tiên scalar cũ, reset activeview xóa cảhai, đổi route clear. Hai ôvuông edit2D độc lập, circle translate profile; derived orthogonal elbows giữ90độ, không tựné/dependency/pinbypass/commitpush.

E030 user giao chỉnh đường nối thủ công: đọc planning/manual-edge-plan.md/evidence. card-atlas:edge.adjustments optional card/mind finite offset±2000worldpx; không persist CSS/path/handles. Canvas edge-editor preview tách model, drop một command, reset activeview, Escape/capture/blur/viewport/sync rollback. Orthogonal dùng node-position segment rails giữ90độ, curved dùng unbundled-bezier; omitted giữlegacy. Không tự tránh card, không dependency, pin incident lock giữ nguyên, không tựcommit/push.

E026–E028 user giao2026-10-28: ảnh trên Canvas dùng summary giữ title model/Detail, text hiện title+summary; khung có tên kéo members; routes curved/straight/orthogonal/zigzag. Đọc planning/group-captions-routing-plan.md/evidence. Groups flat project namespace card-atlas:groups, mỗi card≤1group, derived bounds không persist; move activeview/skip pins, ungroup không deletecard, delete cleanup atomic. Route ở relation card-atlas:edge, giữ legacydefault/lock/line/arrow semantics. Shared overview/shape/Fit/compact policy; không thêm locale controls/backend/dependency. Không tự commit/push theo lệnh E025 cũ đã hoàn tất.

E025 user xác nhận2026-10-17: chỉ một locale selector#locale trên toolbar chính cho toàn web. Không thêm selector vào Detail/feedback/date/overview/help/tab. Popup kế thừa locale; chọn ngôn ngữ trước khi mở modal, giữ native focus/inert và draft guards. Thay yêu cầu cũ đổi locale ngay trong popup. Đọc planning/global-locale-evidence.md khi sửa. User đã yêu cầu commit thay đổi E023–E025, không push.

E023 user giao2026-10-17: Shift+click/Shift+Space toggle, Shift+blankdrag marquee union visible nodes, kéo nhóm chưaghim mộtcommand activeview, pinsđứngyên. Đọc planning/multi-selection-plan.md/evidence. Selection Set session, primary Detail riêng; không JSON/recovery fields. canvas/multi-selection quản lý preview/cancel/guards, graph/move-cards pure atomic helper; giữ Mind fallback khi kéo Card. B101 bulkdelete/edge selection còn BACKLOG. Không tựcommit/push.

E021 user xác nhận2026-10-17: ghim nay khóa node chỉxem (mọikind/cả2view), thay policy E011 chỉ đánh dấu. Đọc planning/pinned-lock-plan.md/evidence trước sửa. Commitinvariant graph/card-lock bảo vệ card/2viewgeometry/rootrole/incidentrelations; unpin-only và UndoRedo/Replace hợp lệ. UI chỉ xem/bỏghim, không transferedit; uniformstyle skip pins và radialgiữpositionpins/báooverlap. Không tự unlock hoặc bypass guard; không thêmJSONfield. Planning ignored local, không tựcommit/push.

Triển khai V1 của JSON-driven Visual Card Graph Editor theo plan và checklist, kiểm chứng và cập nhật tiến độ liên tục đến khi phạm vi người dùng giao hoàn thành. Không có backend/account/auto-persistence trong V1.

Entry ứng dụng bắt buộc: index.html ở gốc repository. CSS, JavaScript, dictionaries vi/en và tài nguyên nằm trong assets/. Không đổi sang app entry ở src/ hoặc public/. planning/ chỉ chứa kế hoạch, checklist và bằng chứng triển khai. V1 đã triển khai tại index.html và assets/. Khi tiếp tục phát triển, đọc trạng thái hiện tại và evidence trong planning/ trước khi chọn task; không tự bắt đầu các mục BACKLOG.

## Đọc trước khi thay đổi

1. Đọc yêu cầu mới nhất của người dùng; yêu cầu này ưu tiên hơn tài liệu cũ.
2. Đọc planning/implementation-plan.md đầy đủ để hiểu phạm vi và quy tắc triển khai.
3. Đọc planning/implementation-checklist.csv để biết trạng thái thực, dependencies, acceptance và evidence.
4. Đọc wordspace/docs/json-driven-visual-card-graph-editor-spec-v2.md cho các mục liên quan và wordspace/docs/visual-card-graph-example.json cho format.
5. Đọc code và evidence hiện có; không giả định TODO nghĩa là chưa có code hoặc DONE nghĩa là đã kiểm chứng đúng. Báo cáo đánh giá ban đầu tại project-context/business/visual-card-graph/visual-card-graph-analysis.md chỉ là lịch sử, không ghi đè các quyết định nâng cấp mới.

Nếu tài liệu xung đột: ưu tiên yêu cầu người dùng mới nhất, rồi plan hiện hành, rồi spec v2, rồi spec gốc. Checklist ghi tiến độ và acceptance; không dùng một dòng checklist để âm thầm sửa nghiệp vụ. Đồng bộ plan/spec/checklist khi thay yêu cầu. Tự quyết định chi tiết kỹ thuật trong phạm vi; chỉ hỏi khi mâu thuẫn làm thay đổi ý định sản phẩm mà không thể suy ra.

## Vòng làm việc cho từng task

1. Chọn task trong phạm vi hiện được giao, có dependencies DONE và không có blocker thực tế. Ưu tiên V1; V1.1/V2 giữ BACKLOG trừ khi người dùng yêu cầu.
2. Kiểm tra code đã tồn tại, điền owner và đặt status IN_PROGRESS trước khi code. Giữ ID ổn định; không reset trạng thái task khác.
3. Implement theo scope/acceptance. Giữ root index.html + assets, model độc lập renderer, commands atomic và UI song ngữ.
4. Chạy verification tương ứng. Không đánh dấu DONE nếu chỉ mới viết code hoặc môi trường chưa cho phép kiểm tra bắt buộc.
5. Ghi evidence cụ thể (commit/PR nếu có, hoặc đường dẫn report với lệnh, kết quả, ngày và browser khi cần); ghi completed_at yyyy-mm-dd; rồi đặt DONE. Không tạo commit hoặc publish chỉ để có evidence nếu người dùng chưa yêu cầu.
6. Cập nhật plan nếu có quyết định triển khai, cập nhật checklist ngay sau thay đổi trạng thái và tiếp tục task sẵn sàng tiếp theo cho tới khi phạm vi được giao hoàn tất.
7. Nếu chưa thể tiếp tục một task, dùng BLOCKED cùng lý do, kiểm tra còn công việc độc lập để làm. Không tuyên bố V1 DONE khi còn TODO/IN_PROGRESS/BLOCKED trong V1.

Khi lượt làm việc kết thúc hoặc chuyển phiên, để lại mục Tiến độ hiện tại trong plan: task đã hoàn tất, task đang dở, files đã đổi, checks đã chạy, blockers và task tiếp theo. Đây là thông tin tiến độ, không thay thế CSV. Không tự thực hiện code khi người dùng chỉ đang yêu cầu sửa plan/tài liệu.

## Quy tắc cập nhật CSV

- Giữ UTF-8 BOM, dấu phẩy, CRLF, header và 14 cột hiện có; quote/escape cell đúng CSV. Dependencies trong một cell dùng dấu chấm phẩy.
- Các status hợp lệ: TODO, IN_PROGRESS, BLOCKED, DONE, BACKLOG. Chỉ task DONE có completed_at. DONE phải có evidence phù hợp acceptance.
- Không đổi ID hoặc renumber khi thêm task. Thêm dependency mới không tạo cycle; release gate phải bao gồm task V1 mới.
- Sau chỉnh CSV: đọc lại, kiểm tra đủ cột, ID unique, dependency tồn tại/không cycle, counts/trạng thái phù hợp plan. Bảo toàn thay đổi người dùng và agent khác.
- Nếu scope task DONE thay đổi, mở lại task bị ảnh hưởng hoặc tạo task bổ sung có trace, không giữ DONE cho acceptance chưa đạt.

## Quy tắc kỹ thuật và tiếng Việt/Anh

- Default vi, có switch Tiếng Việt / English trên toolbar; dictionaries trong assets/js/i18n/. Tất cả UI do ứng dụng cung cấp dùng translation keys, gồm error/dialog/aria labels và Format Guide.
- Switch không reload, mất draft hoặc thay project/history/dirty. Không dịch user content, JSON keys/IDs/enums. Locale chỉ memory phiên và không export.
- File JSON hợp đồng 1.0; giữ extensions; import stage+validate trước replace. Không âm thầm bỏ dữ liệu lỗi hoặc unknown fields ngoài contract.
- Project Model là nguồn dữ liệu đang làm việc. Selection/panel/draft/history là session; renderer adapter không trở thành format file.
- Mọi mutation đi qua commands/transactions; delete cascade, connector-create và editor Apply phải undo nguyên khối.
- Không upload project, analytics nội dung, runtime CDN, project localStorage/IndexedDB hoặc recovery ngầm. Nội dung Markdown/Mermaid phải theo policy của spec. Ngoại lệ mạng duy nhất (E056): trình phát YouTube của liên kết `a.board-video` chỉ được tải sau khi người dùng bấm phát ở màn hình đọc; không tải thumbnail hay bất cứ thứ gì trước đó. Mermaid được vẽ bằng bundle cục bộ, nguồn phải qua `isSafeDiagramSource`.
- Prototype quyết định library và tooling; không áp đặt framework làm thay cấu trúc người dùng chọn. Kiểm tra docs chính thức khi triển khai dependencies và ghi version.

## Kiểm chứng và báo cáo

Test phần logic có hậu quả; dùng browser cho interaction/visual QA. Kiểm tra vi/en, guards, round-trip, unsafe content, network/storage và benchmark theo checklist. Chạy checks cần thiết tương ứng thay đổi; không tạo tests chỉ sao chép implementation.

Trước tuyên bố hoàn thành V1: mọi task release V1 DONE có evidence, các checks/release gate pass, benchmark được ghi và không có blocker chưa giải quyết. Không tự chuyển BACKLOG thành nhiệm vụ bắt buộc hoặc tự publish.

Báo cáo ngắn cho người dùng: kết quả, task IDs hoàn tất, checks đã chạy, hạn chế/blockers và phần còn lại. Phải phân biệt đã code, đã test và chỉ mới có đề xuất. Nếu tool lỗi thì ghi trạng thái thực và tiếp tục phần có thể làm; không bịa evidence.

## Bổ sung policy E006/E007 theo yêu cầu nâng cấp của user

User đã yêu cầu cải thiện trải nghiệm viết tài liệu sau review. Fulltext search, writing mode, draft preview, TOC, template append và Markdown download được phép. Persistence mặc định vẫn tắt; **recovery opt-in** được phép trong IndexedDB, marker bật trong localStorage, UI giải thích rõ và tắt/xóa. Không upload/backend. Điều này thay thế các câu cấm tuyệt đối local persistence ở phần V1 cũ chỉ trong phạm vi recovery opt-in. Giữ JSON 1.0/giới hạn và commands/history; snapshot khôi phục không gồm history.

## Kế hoạch Illustrated Mind Map và node ảnh

Khi triển khai yêu cầu này, đọc thêm [planning/mind-map-plan.md](planning/mind-map-plan.md) và các task MM001–MM020 trong checklist chính. [planning/mind-map-checklist.csv](planning/mind-map-checklist.csv) là bản trích: cập nhật implementation-checklist.csv trước rồi tái tạo bản trích để tránh lệch trạng thái. Giữ graph/Detail dùng chung và geometry theo view; chốt contract tại MM001 trước code. B104/B201 vẫn BACKLOG ngoài phạm vi đã tách. User đã giao cả đợt 1 và đợt 2 MM001–MM020 ngày 2026-10-12. Tiếp tục theo dependencies và evidence; B104/B201 ngoài phần đã tách vẫn BACKLOG.

## Kiến trúc source sau refactor

Đọc [docs/development.md](docs/development.md) và [planning/refactor-plan.md](planning/refactor-plan.md) trước khi mở rộng. Module thấp không import app;common không import domain/UI. Dùng shared forms/feedback/download vàprojectIndex cho committed snapshot,không mutate cached Maps hoặc dùng cache trong mutator. Canvas/preview dùngapplyAppearance chung;CSS giữ base→theme→workspace. npm run check bắtcycles/upwardimports/unused;typecheck gồmcontract vàtyped common/query modules.

## Kế hoạch nâng cấp Feedback 01

Đọc planning/feedback-01-plan.md và FB001–FB029 trong implementation-checklist.csv khi triển khai Gallery, modal Detail, click image viewer, offline node exchange, shapes hoặc resize/font. planning/feedback-01-checklist.csv là bản trích: cập nhật master trước rồi tái tạo. User đã giao đợt 1 ngày 2026-10-12; chỉ implement các đợt được giao, không tự code từ TODO của đợt sau. Khi được giao từng đợt, tuân thủ contract/prototype/gates, giữ root index.html + assets và các guards/history/vi-en. Existing BACKLOG ngoài scope giữ nguyên.

User giao Feedback01 đợt1 FB001–FB010 ngày2026-10-12. Đợt 1 đã hoàn tất; đợt 2 FB011–FB016 được giao ở phần bổ sung dưới, đợt 3–4 chưa được giao. Khi kiểm tra UI, Home Gallery và native Detail modal thay welcome/right-panel cũ; dùng visible controls/project tools, đóng Detail trước drag/connector/collapse trên Canvas. Evidence đợt1: planning/feedback-01-phase1-evidence.md.

User giao Feedback01 đợt2 FB011–FB016 ngày2026-10-12. Đọc contractFB011 trong feedback-01-plan; document-transfer ports và pure node-transfer/markdown-import giữ model/session boundaries. Update vào draft rồi Apply; Add một command sau preview/guard. Giữ unknown extension policies, UTF8/limits/ảnh và active-view geometry. Đợt3–4 chưa được giao. Evidence đợt2: planning/feedback-01-phase2-evidence.md.

## Feedback01 đợt3

User giao FB017–FB023 ngày2026-10-12. Contract shape/font/sizeMode trong feedback-01-plan.md; đọc evidence đợt3 trước tiếp tục. Registry shape dùng chung Canvas/Format/Fit/resize/anchors/hit; không nhận CSS/path trong JSON. Overview và image-file được dùng chung, không viết bản sao. Geometry chỉ activeview; shape ratio inscribed legacy bounds. FB024–FB029 giữTODO, không tự bắt đầu đợt4.

## Feedback01 đợt4

User giao FB024–FB029 ngày2026-10-13. Tiếp tục theo contract FB024 và gate đợt4; FB001–FB023 đã hoàn tất. Shapes mở rộng dùng registry chung, không nhân bản renderer/resize/Fit. Kiểm tra full regression và benchmark mixed shapes/font/images cả hai view trước final gate. BACKLOG cũ giữ nguyên.

Đợt4 FB024–FB029 đã hoàn tất; evidence planning/feedback-01-phase4-evidence.md. FB001–FB029 DONE; BACKLOG cũ ngoài phạm vi. Đọc evidence và trạng thái master trước task mới; không tự triển khai BACKLOG.

## E015 — Overview editor

User giao2026-10-15: đọc planning/inline-overview-plan.md và task E015. Popup overview dùng chung Canvas/Detail draft, namespace card-atlas:typography per-field title/summary/type, bounded fontSize8–72/colorHex/fontFamily system|serif|mono. Default giữ style cũ, không font mạng. UI/card-overview-editor giữ staging, app giữ validation/command; graph/card-typography dùng chung Canvas/Format/Fit/transfer. Click text sửa popup, kéo bằng vùng trống; ↗ mở Detail. Edit lớn tập trung Markdown, tags/màu ở Format. Planning chỉ local ignored; không force-add.

## E016 — Đồng nhất typography

Đọc planning/uniform-overview-plan.md và E016 khi sửa bulk style. Đây là action cho mọi card hiện có, không profile mặc định cho card mới. Chỉ copy style, giữ chữ của các card khác; Canvas một command, Detail không còn staged style pending (Apply trong Format dock commit ngay, profile truyền thẳng vào applyDraft; không lưu vào recovery snapshot). Apply/Fit validate toàn candidate và fail atomic, chỉ geometry activeview. Không ghi pending checkbox vào project JSON. Anchor popup dùng shared anchorDialog observer, không để locale/textarea đẩy actions khỏi viewport.

## E017 — Format/Edit UX

Đọc planning/format-edit-upgrade-plan.md và review evidence trước sửa UI này. Format markup tách detail/card-format-fields; typography/Tags chỉ popup overview, Tags chưa edit giữ array nguyên dạng (có literal comma). Không đưa titleFontSize legacy trở lại UI Format; vẫn đọc JSON và reset khung giữ giá trị đó. Auto Fit một selector, preset radius0/24 tích hợp shape selector, không bind data-shape chung vào readonly preview. Root chỉ Mind, ảnh theo kind/cover; same-tab giữ caret/scroll/disclosures, đổi tab reset scroll. Header CSS inspector phải direct-child để không đổi card fonts/margins và làm Fit sai. Planning vẫn ignored local.

## E066 — Timeline

Đọc wordspace/tasks/25_timeline_view/planner/plan.md và mục E066 trong docs/development.md khi sửa Timeline. Contract: `card-atlas:timeline` {version:1} ở project và `card-atlas:schedule` {start, end?} ở card (ngày lịch local, end >= start); đổi contract phải đồng bộ schema/validator/types/Format Guide/examples/round-trip test. Ngày hiển thị: schedule.start, rồi ngày trên note, rồi Chưa xếp lịch; ngày suy diễn không bao giờ ghi vào JSON. Timeline là session surface: `store.activeView` giữ view canvas, cờ `timelineActive` không vào JSON/history/recovery. Project có timeline thì mở vào Timeline. Nút Timeline trên thanh chuyển view LUÔN hiện (và option trong Detail): bấm khi chưa có timeline thì qua guard như switchMapView, một command `enableTimeline` rồi vào Timeline (toast, Undo gỡ). Menu ? chỉ còn `timeline-remove` (hiện khi có timeline, có xác nhận); không còn `timeline-create` (CA-UX-08). Dự án mới: checkbox Timeline mặc định được tick (bỏ tick vẫn được). Thư viện note (E074) cũng thêm note trên Timeline. Nút **Thêm note** trong toolbar/empty state Timeline tạo một note mới (bên phải các note, `schedule.start` = hôm nay) trong một command, chọn nó và mở Detail; chặn khi draft dirty/feedback/layoutPreview. Timeline là HTML riêng, không Cytoscape, không đổi geometry của view canvas. CSS `timeline.css` nằm sau pixel-cat, trước responsive. Mọi text qua `t(key)` vi/en. Export Word/MD ghi thời gian khi có schedule.

## E067 — Board con cho node Timeline

Đọc wordspace/tasks/26_timeline_node_boards/planner/plan.md và mục E067 trong docs/development.md khi sửa board con của Timeline. Contract: `card-atlas:owner` `{nodeId}` ở card; chỉ một cấp (owner là card gốc), chỉ khi project có timeline; relation/group/Mind root phải cùng phạm vi; đổi contract phải đồng bộ schema/validator/types/Format Guide/examples/round-trip test (`graph/card-scope.js`). Timeline chỉ hiện node gốc kèm nút đếm card con để mở board; header và nút quay lại khôi phục board gốc/view trước; board gốc chỉ có card gốc. Phạm vi board đang mở là session, không vào JSON/history/recovery. Card mới tự gán owner theo board đang mở (`adoptNewCards` trong `change()` của store). Xoá node có con phải xác nhận và Undo trả cả node lẫn con. Gỡ Timeline đưa con ra board gốc trong một command. Mind Map trong board con xem E070. Search điều hướng vào đúng board rồi chọn card. Copy/paste, selection JSON và export giữ owner khi owner nằm trong lựa chọn. Chưa làm: nhiều cấp lồng, kéo card giữa board. Mọi text qua `t(key)` vi/en.

## E068 — Xem tất cả & header board node

Đọc wordspace/tasks/27_timeline_overview_board/planner/plan.md và mục E068 trong docs/development.md khi sửa chế độ Xem tất cả hoặc header board node. Chế độ **Xem tất cả** (session, không vào JSON/history/recovery) vẽ mọi board trên một canvas: note chung (không có owner) giữ vị trí thật; mỗi node Timeline có con thành một khung, card node đứng đầu khung, các card con xếp trong khung; khung theo thứ tự Timeline. Vị trí trong chế độ là vị trí ảo do `overviewLayout(project)` → `{project, frames}` (`graph/board-overview.js`, thuần) tính ra, không ghi vào model; viewport là session. Khoá bố cục: chặn kéo/resize/xoá/nối/tạo/dán/chuyển Mind/Undo-Redo làm đổi bố cục; cho phép chọn, xem, mở Detail, pan/zoom, tìm kiếm, vào board. Mind Map hoặc Note Board thoát chế độ. Group gốc chứa node bị dời bị ẩn trong chế độ. Lối vào duy nhất là nút **Xem tất cả** trên toolbar Timeline; nếu đang chọn đúng 1 card thì cuộn tới card đó. Bấm khung (`createBoardFrames`, `canvas/board-frames.js`) vào board của node; Back quay về Xem tất cả. Card Timeline bỏ "Mở trên Note Board"; nút "Mở board · N note" là hành động chính. Header board node thay breadcrumb: tiêu đề/mô tả là title/summary của node, sửa tại chỗ bằng overview editor, không thêm trường JSON. Mọi text qua `t(key)` vi/en. Bổ sung: sửa title/summary từ header board node hiện toast `noteTextUpdated` (không dùng `formatUpdated`); `fitOverview()` căn khung nhìn né vùng header và thanh zoom; kéo card trong Xem tất cả hiện toast khoá `boardOverviewLocked` (một lần mỗi lượt kéo).

## E070 — Mind Map trong board của node

Đọc wordspace/tasks/28_node_board_mind_map/planner/plan.md và mục E070 trong docs/development.md khi sửa Mind Map trong board con. Contract: `card-atlas:mind-map.boardRoots` `{[nodeId]: rootId}` ở cấp project (cạnh `rootId`; node ghim vẫn đổi root board được, card không bị đánh dấu). Ràng buộc: node tồn tại và không có owner, root tồn tại và thuộc đúng board của node, tức `ownerOf(root) === nodeId` (sai → `mindBoardRootScope`, path `extensions.card-atlas:mind-map.boardRoots.<nodeId>`); không branch nào trỏ vào root (rootId hoặc giá trị boardRoots) → `mindMap`; boardRoots rỗng bỏ key; xoá card dọn entry có key/value là card đó; gỡ Timeline bỏ boardRoots nhưng giữ branch. `projectScope` với board node đặt `rootId` = root của board (nếu root nằm trong phạm vi), board gốc chỉ có `rootId` dự án. Trong board, Note Board | Mind Map (và select Detail) chuyển view trong board; rời board qua link tên dự án/Back/Timeline; vào board luôn là Note Board. Lần đầu Mind trong board chưa có root: qua guardDraft rồi mở dialog convertMind có sẵn, ứng viên là note chưa ghim của board (mặc định card đang chọn nếu thuộc board, hint `mindConvertBoardHint`); Huỷ ở lại Note Board; board rỗng báo `mindNoCards`, mọi note ghim báo `mindAllPinned`. Convert/Arrange/Expand all/Set root/Clear root chỉ tác động board đang mở, một commit và một Undo. Convert ở board dự án không còn hạ branch của card thuộc board node. Viewport session theo (board, view); lần đầu Mind fit + `capFitZoom`. Header board không che công cụ Mind (`.mind-map-tools`, `.layout-preview-bar`) nhờ `--board-scope-height` từ ResizeObserver trong `board-scope-bar.js`. Mất node khi đang ở board Mind: về board gốc với view `scopeReturn.view ?? 'card'` + toast `boardScopeClosed`. Export Word/Markdown ở view Mind xếp con của node có root board theo cây board (branchOrder từ root), phần còn lại theo geometry Mind; Note Board không đổi. Selection JSON giữ `boardRoots[n]` chỉ khi node và root cùng được chọn; copy/paste và nodeFile không mang root. Template không đổi. Mọi text qua `t(key)` vi/en.

## E069 — Tiêu đề và mô tả của Timeline

Timeline có tiêu đề và mô tả ngắn (mục đích) riêng, lưu trong `extensions['card-atlas:timeline']` = `{version: 1, title?, description?}`: title ≤ 200 ký tự, description ≤ 500, phải có ký tự không phải khoảng trắng; chuỗi trống thì bỏ key. Helper thuần `timelineInfo(project)` và `setTimelineInfo(project, {title, description})` (mutator trim, trả false khi không đổi hoặc Timeline đang tắt) ở `graph/timeline.js`; schema, `graph/types.ts`, `project.schema.json` (deepEqual test), round-trip test và template "Kế hoạch theo Timeline" đồng bộ; selection export/node transfer giữ nguyên extension. UI: khối `.timeline-intro` góc trái trên của Timeline (tiêu đề font chrome viết tay + mô tả clamp 2 dòng, placeholder dịch được khi trống) là button; bấm/Enter mở popup `ui/timeline-info-editor.js` (dialogSurface + anchorDialog, Huỷ/Áp dụng/Escape, trả focus). Áp dụng = một commit = một Undo, toast `timelineInfoUpdated`; bị chặn khi draft dirty/feedback/layoutPreview hoặc editor khác đang mở (toast `timelineInfoBlocked`). Tiêu đề/mô tả là nội dung người dùng, không dịch; chỉ placeholder, nhãn và aria qua `t(key)` vi/en. Không áp dụng cho board node hay Xem tất cả.

## E071 — Thêm vào nhóm / Bỏ khỏi nhóm

Đọc wordspace/tasks/29_group_add_remove_note/planner/plan.md và mục E071 trong docs/development.md khi sửa. Không đổi contract JSON: chỉ thay `cardIds` của nhóm qua một command (một Undo). Thanh `#selection-tools` có nút **Thêm vào nhóm…** (chỉ khi mọi note chọn chưa thuộc nhóm; mở popover cây nhóm của board đang xem, `ui/group-picker-popover.js`) và **Bỏ khỏi nhóm** (note trong nhóm con về nhóm cha, note nhóm gốc ra ngoài; bị chặn bằng `groupNeedsMember(Nested)` nếu nhóm hết note và không có nhóm con). Chọn hỗn hợp: Thêm bị disable, Bỏ chỉ đụng note có nhóm. Chọn 1 note bằng click hiện thanh dạng compact (chỉ nút nhóm). Mỗi note còn có nút **+/−** ở dải trạng thái (`.card-group-button`, `canvas/adapter.js paintGroupButtons`): + mở cùng picker cho note đó, − bỏ note khỏi nhóm; đây là lối vào thứ hai có chủ ý (khám phá được ngay trên note, không cần chọn trước). Picker lật lên trên khi gần đáy (`anchorDialog(..., { flip: true })`, chỉ picker dùng), Tab đóng picker và trả focus về nút mở; nút khoá dùng `aria-disabled` + toast giải thích. Bỏ note khỏi nhóm con báo `groupCardsMoved` (về nhóm cha). Tiêu đề en số ít dùng biến thể `...One`. Thêm note vào nhóm bỏ các mũi tên nhóm của chính note đó vào nhóm đó hoặc nhóm cha. Note ghim vẫn thêm/bỏ được; khoá khi Xem tất cả hoặc layout preview. Logic thuần ở `graph/card-groups.js` (`addCardsToGroup`, `removeCardsFromGroup`, `removeFromGroupIssue`, `groupOutline`).

## E072 — Group Highlight trên Timeline

Đọc wordspace/tasks/31_timeline_group_highlight/planner/plan.md khi sửa. Phần suy diễn nhóm từ Mind Map branch đã bị E074 thay thế, và mô hình chip nhóm đã bị E077 thay thế (nhóm là node, chip là note nguồn mũi tên); quy tắc session/highlight bên dưới vẫn áp dụng. Không đổi contract JSON. Phân cấp = relation branch của Mind Map trên board dự án (cả hai đầu không có owner; relation reference và card trong board node bị bỏ qua). Root = `mindRootOf(project, null)`, bị loại. Nhóm = card Timeline không phải root là branch parent của ≥1 card Timeline; tên = title (không dịch), key = card id. Thành viên = con branch trực tiếp (parent gần nhất); node nhóm lồng là thành viên của nhóm cha; nhiều parent → thuộc mỗi nhóm; còn lại là Ungrouped; không có root → mọi parent đều là nhóm. Không ẩn gì: node root/nhóm vẫn là card. Chọn nhóm giữ thành viên + node nhóm ở opacity đầy đủ, làm mờ phần còn lại 0.25 (200ms, tắt khi reduced-motion, `:focus-within` bỏ mờ). Chip All hoặc bấm lại chip đang chọn thì bỏ lọc. Hàng chọn `.timeline-groups` ẩn khi không có nhóm; chip Ungrouped chỉ hiện khi áp dụng; số đếm bỏ qua bộ lọc status. Chỉ là session state (không vào JSON/history/recovery), giữ qua đổi view, reset khi mở/import/tạo project hoặc khi nhóm biến mất. Logic thuần `graph/timeline-groups.js` `timelineGroups` (cache WeakMap); view ở `ui/timeline-view.js`; i18n key `timelineGroup*`; test `timeline-groups-core.test.mjs` và `timeline-group-highlight.spec.mjs`.

## E073 — Bộ example chuẩn và chuẩn hoá file project

Đọc wordspace/tasks/32_examples_and_workspace_refresh/planner/plan.md khi sửa. Không đổi contract JSON. Chính sách: không đổi id, số lượng, title hay geometry của example hiện có (nhiều spec ghim chúng: feedback-01 = tile, learning, mind, gallery-core categories); example mới chỉ thêm vào category `project`/`work` (E075 thay thế quy tắc này). Hai entry catalog mới: `timeline-atlas` (project, ngay sau `timeline-plan`, titleKey `templateTimelineAtlas`, `assets/data/timeline-atlas-example.json`) và `group-atlas` (work, ngay sau `architecture`, titleKey `templateGroupAtlas`, `assets/data/group-atlas-example.json`); preview ở `assets/images/templates/`. Pipeline: `scripts/generate-timeline-atlas.mjs` / `scripts/generate-group-atlas.mjs` (sinh JSON + SVG) → `scripts/refresh-example-documents.mjs` (chạy hai lần; lần hai không được có diff; note "Detail components" hiện có giữ nguyên geometry). CẢNH BÁO: `scripts/refresh-template-library.mjs` và `scripts/generate-showcase.mjs` là thời Markdown, KHÔNG chạy (làm mất HTML document và vỡ gallery-core).

`scripts/normalize-project-files.mjs --out NEW_DIRECTORY [--plan PLAN.json] FILE_OR_DIRECTORY [...]`: stage → áp action → serialize như Export, ghi `report.json`. `--out` phải chưa tồn tại; không bao giờ ghi đè input. Plan JSON là action theo file: `timeline` (`title?`, `description?`), `convertMind` (`rootId`), `schedule` (`items[{cardId,start,end?}]`). Action `timeline` thay cả title và description nên luôn truyền title. Bất biến kiểm sau mỗi action: note ghim và text note không đổi (`assertPinnedUnchanged`), chỉ phần extension thuộc action được đổi.

Ma trận tính năng chuẩn (mỗi example một dòng):
- showcase: Note Board + Mind Map, shape đa dạng, 6 nhóm phẳng, route mũi tên, tài liệu HTML.
- learning-atlas: khung học tập, Mind Map, 2 nhóm phẳng.
- personal / journal / roadmap: note board gọn, mẫu bắt đầu nhanh theo chủ đề.
- english: đuôi -s/-es và -ed, Mind Map học tập.
- mind / mind-knowledge / mind-project: Mind Map thuần (view mind).
- architecture: Note Board 4 card (example.json), các loại relation; nhiều spec dùng card-user-api.
- howto (E075): Mind Map "Cách dùng Card Atlas", 8 nhánh phủ BP-01..BP-11 + note hướng dẫn, 3 nhóm trên Note Board.
- learn-topic / learn-topic-blank (E075): Mind Map học Git (code, table, alert, status, một reference); blank dùng `[...]`.
- project-plan / project-plan-blank (E075): Timeline 3 giai đoạn (nhóm ngoài cùng), board node, status, comment, mũi tên nhóm; blank không có schedule.
- notes-journal / notes-journal-blank (E075): Note Board 4 nhóm, note ghim, createdDate, comment.
- system-architecture / system-architecture-blank (E075): Note Board nhóm lồng, relation calls/event/dependency, Mermaid + ADR, mũi tên nhóm.
- timeline-plan: Timeline với lịch (điểm/khoảng), status, comment, board con (owner), title/description Timeline.
- timeline-atlas: Timeline đầy đủ: 3 nhóm phase từ nhóm ngoài cùng của board dự án, nhóm lồng review (chú thích, không có chip), một mũi tên nhóm, board con có Mind (`boardRoots`), schedule, status, comment, title/description Timeline, reference, View all.
- group-atlas: nhóm lồng 3 cấp, mô tả nhóm, mũi tên nhóm, status, comment; chỉ Note Board.

## E074 — Nhóm ngoài cùng là nhóm Timeline và thư viện note trên Timeline

Đọc wordspace/tasks/33_groups_as_timeline_nodes/planner/plan.md khi sửa. Không đổi contract JSON. **Các quy tắc R1–R9 về chip/thành viên (`timelineGroups`) đã bị E077 thay thế (nhóm ngoài cùng nay là node, chip là note nguồn mũi tên); phần thư viện note bên dưới được giữ, trừ mục note khi Timeline ở group mode.** Quy tắc (`graph/timeline-groups.js`, `timelineGroups(project)` → `{groups: [{id (group id), title, description, memberIds}], groupsOf, ungrouped}`, cache WeakMap): R1 nhóm ngoài cùng (không parentId) của board dự án có ≥1 note Timeline (không owner) là một chip; nhóm trong board node không bao giờ. R2 thành viên = frame member của nhóm (gồm nhóm con) cộng note có mũi tên (`links`) vào nhóm hoặc nhóm con của nó, lọc note Timeline, theo thứ tự Timeline. R3 một note thuộc nhiều nhóm được. R4 nhóm con chỉ là chú thích: không có chip, note/mũi tên tính cho nhóm ngoài cùng. R5 Ungrouped = note Timeline không thuộc nhóm nào. R6 thứ tự chip theo note đầu tiên trên Timeline. R7 title/description là nội dung người dùng, không dịch. R8 Mind Map branch không còn tạo nhóm (không import mind-map). R9 highlight chỉ là session (lit = memberIds). Khi nhóm được chọn có description, dòng `.timeline-group-description` dưới hàng chip hiện mô tả (chip `aria-describedby`, `title` = tên + mô tả), không làm dịch chip/toolbar/strip.

Thư viện note (`#shape-library`) hiện trên Timeline: bấm một mục thêm note ở cuối Timeline với `schedule.start` = hôm nay trong một commit (`timelineNoteSpot`), điểm thả bị bỏ qua; mục shapes bị ẩn trên Timeline. Mục **Nhóm Timeline** (`data-palette-kind="timeline-group"`, `createPaletteGroup`) tạo một note trong một nhóm mới bằng một commit (một Undo) rồi mở group editor với tên được chọn sẵn; Huỷ giữ nhóm và toast nhắc bấm Undo để gỡ. Trong board node mục bị khoá bằng `aria-disabled="true"` (không `disabled`) + toast `timelineGroupBoardOnly`; hint ở Note Board nhắc thành viên nhóm vẫn nằm trên Note Board. i18n: `kindTimelineGroup`, `kindTimelineGroupHint`, `timelineGroupBoardOnly`, `quickHelpGroupTimeline*`, viết lại `timelineGroupsHint`/`timelineGuide`/`aiGuide`/`groupsGuide`/`libraryHint` (vi/en). - **Detail của nhóm** (đổi contract được duyệt): `extensions["card-atlas:groups"].groups[]` có thể có `document` (cùng cấu trúc/validation với `card-atlas:document` của note: `{version: 1, format: "html-bs5", components}`) và `images` (cùng dạng `card-atlas:images`); JSON Schema chỉ khai `object`, nội dung kiểm bằng `documentIssues`/`imageAttachmentIssues` qua `groupDocumentIssues` (`json/validator.js`), đường lỗi trỏ tới nhóm. Ghi qua `setGroupDocument` (một command, một Undo; document rỗng thì xóa field). `detail/group-detail.js` là dialog thứ hai (`#group-detail-panel`, `dialogSurface`) dùng lại `renderHTMLDocument` và `mountBlockEditor`: tab Tổng quan/Soạn thảo, Áp dụng = một commit rồi đóng + toast `editorSaveSuccess`, đóng/Escape/bấm ngoài đi qua cùng dialog nháp như note (Hủy giữ nháp, Bỏ, Áp dụng), trả focus về nút ↗ (tìm lại qua `timeline.groupElement`). Title/description vẫn sửa ở group editor. Selection export giữ nguyên, Word/Markdown in document dưới mô tả nhóm. Gỡ nhóm (Note Board hoặc nút −) xóa cả Detail; Undo khôi phục.
- **Nút −**: `timelineGroupRemove` mở `dialog()` chung (Không/Có), Không hoặc Escape giữ nhóm; Có chạy `removeGroup` một commit, Undo khôi phục; focus về toolbar vì node biến mất.
- Test: `group-document-core.test.mjs`, `timeline-groups-core.test.mjs`, `timeline-group-highlight.spec.mjs`, `timeline-library.spec.mjs`, fixture `tests/fixtures/timeline-groups.json`.

## E075 — Bộ ví dụ best practice, mẫu trống và ẩn ví dụ cũ

Đọc wordspace/tasks/34_best_practice_examples/planner/plan.md khi sửa. Không đổi contract JSON. Thay thế quy tắc E073 "example mới chỉ thêm vào project/work, không đổi số lượng tile".

- Gallery hiện 11 ví dụ: `howto`, `learn-topic`(+`-blank`), `project-plan`(+`-blank`), `notes-journal`(+`-blank`), `system-architecture`(+`-blank`), `group-atlas`, `timeline-atlas`. Ẩn 11 ví dụ cũ (giữ file JSON): showcase, learning-atlas, personal, english, mind, architecture, roadmap, timeline-plan, journal, mind-knowledge, mind-project.
- Catalog có cờ `hidden: boolean` (giá trị khác boolean làm `load()` lỗi). `createTemplateGallery({ includeHidden })`; `app.js` bật khi `?examples=all`. Test dùng cờ này; KHÔNG thêm UI cho nó.
- Generator mới: `generate-howto-map|learn-topic|project-plan|notes-journal|system-architecture.mjs` dùng `scripts/example-kit.mjs`, rồi `refresh-example-documents.mjs` chạy hai lần (lần hai không diff). Mỗi example có id prefix riêng.
- Mẫu trống (id kết thúc `-blank`): placeholder `[...]`, không schedule, có note "Cách điền mẫu", không có sample "Detail components" (`BLANK_SUFFIX`).
- Quy tắc BP-01..BP-11 nằm ở `docs/best-practices.md`; trong app chỉ trỏ tới qua `quickHelpIntro` và example `howto` (CA-UX-08).
- Test: `gallery-visibility-core.test.mjs`, `gallery-hidden.spec.mjs`, `best-practice-examples.spec.mjs`, `best-practice-i18n-core.test.mjs` và các `*-example-core.test.mjs` của từng example.

Prompt ChatGPT (E075): menu ? có 2 mục sao chép prompt — "sắp xếp lại theo best practice" (`docs/project-restructure-prompt.md`, Timeline chỉ khi có ngày thật) và "sắp xếp lại có Timeline" (`docs/project-timeline-prompt.md`, luôn bật Timeline, 2–5 nhóm giai đoạn ngoài cùng, không bịa ngày). Sửa nguồn trong `docs/` rồi chạy `npm run sync:prompt`; app chỉ đọc `assets/data/`. Test: restructure-prompt-core, restructure-prompt.spec.

## E076 — Gộp nhóm thành nhóm cha

Đọc `wordspace/tasks/35_wrap_groups_into_parent/planner/plan.md` (D1–D7, Q1–Q5) khi sửa. Không đổi contract JSON 1.0.

- Phát hiện (`wrapGroupsPlan`, thuần): vùng chọn gồm trọn các nhóm cùng một cấp (kể cả nhóm con) cộng note rời ở cùng cấp đó. Thiếu note của nhóm → `groupWrapPartial`; lẫn nhiều cấp → `groupWrapLevel`; kết quả lồng quá 3 cấp → `groupWrapTooDeep`. Không có nhóm trọn vẹn → rơi về `newGroupParent` (tạo nhóm con như cũ).
- Chọn trọn một nhóm phẳng duy nhất = gộp (nhóm cha nằm trên nó); chọn một phần nhóm vẫn tạo nhóm con.
- Cùng nút "Tạo nhóm" đổi thành "Gộp thành nhóm cha" (`groupWrap`), không thêm control mới (CA-UX-08). Nhóm 1 note đơn lẻ không gộp được vì nút cần ≥2 note.
- Một commit (một Undo) rồi mở group editor trên nhóm cha mới với tên được chọn sẵn (đặt tên = bước Undo thứ hai); Cancel → toast `groupWrapCreatedUndo` nhắc Undo. Link giữ nguyên trên các nhóm con.
- Timeline: gộp các nhóm ngoài cùng thì nhóm cha là chip duy nhất (tooltip `groupWrapTimelineHint*` + toast `groupWrapTimelineDone*`). `timelineAffected` tính trong `app.js` (tránh import cycle).
- Helper `graph/card-groups.js`: `wrapGroupsPlan`, `wrapGroups`.
- Test: `wrap-groups-core.test.mjs`, `group-wrap-i18n-core.test.mjs`, `group-wrap.spec.mjs`, `group-wrap-timeline.spec.mjs`.
Sau review E076: nút `group-create` khoá bằng `aria-disabled` (như group-add/remove), bấm khi khoá thì toast lý do; editor nhóm luôn focus và chọn sẵn `#group-name` (kể cả màn ≤ 800px cao); gộp xong bỏ chọn và đưa focus về khung nhóm cha mới (fallback nút Fit, không bao giờ `body`); toast gộp hiện ở trên. Đề xuất ngoài phạm vi: Fit chừa chỗ cho thanh chọn.

## E077 — Nhóm là node của Timeline, note nguồn mũi tên là chip

Đọc `wordspace/tasks/38_timeline_groups_as_nodes/planner/plan.md` (G1–G8, OQ-a..h) khi sửa. Contract JSON 1.0 chỉ thêm `document`/`images` tùy chọn cho nhóm (xem mục Detail của nhóm bên dưới). Thay thế quy tắc chip/thành viên của E072 và E074 (R1–R9); phần thư viện note và highlight session của E074 vẫn áp dụng.

- Mô hình (`graph/timeline-groups.js`, `timelineGroups(project)` → `{groups, chips, otherIds, groupsOf, ungrouped, looseIds}`, cache WeakMap, chỉ dùng trên snapshot đã commit): nhóm ngoài cùng của board dự án có ≥1 thành viên note không owner là một **node Timeline**; nhóm trong board node không bao giờ. `memberIds` = frame member không owner (kể cả nhóm con), theo thứ tự Timeline; mũi tên (`links`) không còn thêm thành viên.
- **Group mode** khi có ≥1 node nhóm; không có thì Timeline cũ theo từng note (legacy, DOM không đổi). Trong group mode note ngoài mọi nhóm là **note rời** (`looseIds`) và hiện như card note thường (cùng `buildEntry`/`buildUnscheduled`, gộp với node theo ngày) dưới chip Khác, trừ **note cấu trúc** thì bị ẩn: note chip (nguồn mũi tên nhóm), tổ tiên của chip qua relation card (At Home → 01. Bedroom → nhóm) và con relation trực tiếp của các tổ tiên đó (nên 01. Bedroom vẫn ẩn sau khi gỡ nhóm của nó; hậu duệ sâu hơn là note thường). Tính một lần O(N+E) (`structuralIds`). Note cấu trúc vẫn ở Note Board, View all và tìm kiếm; tìm note không có hàng (`shows` false) thì chuyển về Note Board qua guard.
- Ngày nhóm **suy ra, không bao giờ lưu**: start = min, end = max (`end ?? start`) ngày hiển thị của thành viên; không có ngày thì node nằm trong "Chưa xếp lịch". Hiện read-only kèm nhãn "từ các note"; sửa ngày ở từng thành viên.
- Chip = note không owner là `source` của một mũi tên nhóm (kể cả vào nhóm lồng) → làm nổi bật các node nhóm được nối tới; nhóm không có note nào nối vào và các note rời nằm dưới chip **Khác/Other** (đếm cả hai, làm nổi bật cả hai; dưới chip note thì note rời bị làm mờ); chip All hoặc bấm lại để bỏ lọc. Hàng chip chỉ hiện khi có ≥1 chip note. Dòng mô tả dưới chip hiện `summary` của note chip (nội dung người dùng, không dịch). Highlight là class toggle trên `[data-group-id]`, không rebuild; chỉ session.
- Node: tiêu đề mở group editor (`editGroup`), card dùng lại cấu trúc `.timeline-card` của note (tiêu đề và icon bảng màu mở group editor, icon ↗ mở Detail của nhóm, icon − gỡ nhóm sau xác nhận Có/Không; hàng "Chưa xếp lịch" của nhóm cũng có ↗ và −; ngày dẫn xuất "từ các note", mô tả, footer). Màu giấy/chữ/viền lấy từ note thành viên đầu tiên theo thứ tự Timeline; trạng thái là chip chỉ đọc suy ra từ thành viên (`groupStatus`: có note in-progress → in-progress; tất cả done → done; còn lại → new, kể cả blocked/cancelled), không lưu vào JSON; nút "N note" (style như nút board của note) chuyển sang Note Board qua guard draft của `switchMapView` (bị chặn thì ở lại Timeline), chọn đúng các note thành viên và `adapter.fitCards` đưa chúng vào khung nhìn. Không còn danh sách thành viên inline; board con (E067) của note mở từ Note Board/View all. `shows(id)`, `element`, `reveal` trỏ note thành viên về tiêu đề node chứa nó. Note ghim vẫn chỉ xem (CA-UX-07).
- Thêm: toolbar **Thêm nhóm** thay **Thêm note** trong group mode (cùng hành động `createPaletteGroup`, một commit, một Undo); thư viện note (`#shape-library`) KHÔNG khóa: mục note thêm note ở cuối với `schedule.start` = hôm nay trong một commit (đường `timelineNoteSpot` như legacy), note mới hiện là thẻ rời dưới chip Khác/Other và được chọn/reveal; shape vẫn ẩn trên Timeline. Legacy giữ Thêm note.
- i18n mới: `timelineAddGroup*`, `timelineCountGroups*`, `timelineGroupOther*`, `timelineGroupNoteChipAria*`, `timelineGroupMembers*`, `timelineGroupOpen*`, `timelineGroupEdit`, `timelineGroupDateDerived*`; đã gỡ `timelineGroupUngrouped*`, `timelineGroupChipAria*`, `timelineGroupHighlightCount`. Test: `timeline-groups-core.test.mjs`, `timeline-group-highlight.spec.mjs`, `timeline-library.spec.mjs`, `group-wrap-timeline.spec.mjs`.
Sau review E077 (đã xử lý F07/P1–P4, Firefox không chạy được vì chưa cài): chip trạng thái suy ra của node (`span.timeline-status-chip.is-derived`) có viền nét đứt `--timeline-card-soft` và không đổi khi hover (tín hiệu ngoài màu rằng chỉ đọc; logic/tooltip không đổi). Node nhóm dùng icon bút chì với class `.timeline-edit` và `tabindex="-1"` (đường bàn phím chỉ là nút tiêu đề); note vẫn giữ `.timeline-color` + bảng màu (đổi màu nhanh). Detail của nhóm có nhãn loại `.panel-kind` ("Nhóm"/"Group", key `groupDetailKind`) đứng trước `#group-detail-title` và text rỗng riêng `groupNoContent` (nhắc tab Soạn thảo khối, biểu tượng bút); `noContent` của note giữ nguyên. Sau Undo/Redo, nếu nút lịch sử đang focus bị disable thì focus chuyển sang nút còn lại (toolbar và `[data-panel-action]` của Detail), không rơi về `body`. Khi `#chatgpt-launcher` đang hiện, Timeline thêm padding phải để card cuối cuộn ra khỏi tab nổi. Test: `e077-followups.spec.mjs`.

## E078 — Tìm note trên header

Đọc `wordspace/tasks/39_search_in_header/planner/plan.md` khi sửa. Không đổi contract JSON. Thay thế ngăn tìm kiếm trong sidebar: `#search-drawer`, nút sidebar `[data-action=search]` cũ và key `closeSearch` đã bị gỡ (CA-UX-08: một lối vào tìm kiếm). Logic điều hướng khi chọn kết quả giữ nguyên (E067/E068/E077: board con, Timeline `shows`/`reveal`, fallback Note Board qua guard draft).

- Vị trí: `#note-search` nằm trong nhóm trái của header, ngay sau tên project: Logo → Tên project → Tìm kiếm (ô rộng 260px, khoảng cách tới tên project 16–18px), sau đó là khoảng trống co giãn rồi `.toolbar-actions` ("Tạo mới" … Trợ giúp, thứ tự không đổi); `#note-search` không còn là con của `.toolbar-actions`. Từ 1151px là ô nhập thật (`#search`, placeholder `search`, gợi ý phím `searchShortcut`); 801–1150px chỉ còn icon, khi mở thì cùng `#search` nằm trên cùng popover (một input DOM nên id/test ổn định). Ẩn ở Home (`.home-mode`) và `inert` dưới Detail modal.
- Popover `#search-results`: dòng đếm `#search-count` (`role="status"`; key `searchCountAll`/`searchCountAllOne` khi query rỗng, `searchCountMatches`/`searchCountMatchesOne` khi có query, định dạng bằng `number()`), danh sách `#card-list` (`role="listbox"`), dòng gợi ý phím `searchKeysHint`. Hàng là `div.card-row[role=option]` với `id="search-option-<i>"` và `aria-selected` (highlight bàn phím, có dấu hiệu ngoài màu); `.active` vẫn nghĩa là note đang chọn trên canvas. Nội dung hàng, tập kết quả và dòng phạm vi board (E067) giữ nguyên. Danh sách vẫn render khi đóng.
- Combobox (`ui/note-search.js`, `createNoteSearch`, chỉ DOM, không import app/store/i18n; ports `root`, `input`, `trigger`, `panel`, `list`, `canOpen`, `onQuery`): focus luôn ở `#search`; ↑/↓ mở nếu đóng rồi di chuyển highlight (`aria-activedescendant`); Enter chọn hàng đang highlight bằng `option.click()` (cùng đường với chuột; không highlight thì không làm gì; gõ query tự highlight kết quả đầu); Esc đóng và trả focus về opener (nút icon, hoặc phần tử đang focus trước Ctrl/Cmd+F; mở bằng click vào ô thì ở lại ô), `stopPropagation` để Esc canvas không bỏ chọn; Tab, focus rời `#note-search` hoặc pointerdown bên ngoài thì đóng, không đổi focus. **Không bao giờ mở khi chỉ focus** (Tab vào, focus trả về sau khi đóng Detail). Ctrl/Cmd+F ngoài ô nhập mở và chọn sẵn text của `#search`; trong ô thì `preventDefault` và chọn text. Listener document chỉ có khi đang mở.
- Chọn thành công thì đóng popover không khôi phục focus (blur `#search` trước khi mở Detail; khi đóng Detail focus về note/entry vừa chọn qua fallback của `dialogSurface`, không về `#search`) và **giữ nguyên query**. Chọn bị chặn (guard draft Cancel, layout preview, feedback) thì giữ nguyên query/draft (CA-UX-01). Khi Format dock có draft chưa áp dụng, click vào ô tìm kiếm đi qua guard "click ra ngoài" sẵn có của dock. Mở/import/tạo project thì xóa query và đóng; vào Home thì đóng.
- Esc khi popover đã đóng giữ query và không mở lại; Ctrl/Cmd+F trong ô mở popover rồi bôi đen; không có kết quả thì chỉ hiện "Không tìm thấy note" (ẩn dòng đếm và gợi ý phím). `dialogSurface` coi opener là `body` như không có trigger và dùng fallback.
- `app.js` chỉ wiring: `noteSearch`, `renderList()` → `renderCardList` rồi `noteSearch.sync()`, action `search` = `noteSearch.toggle()`.
- i18n: `search` ("Tìm note…"/"Find notes…"), `searchNodesShortcut`, `searchShortcut`, `searchCount*`, `searchKeysHint`; `searchNodes` giữ nguyên. Test: `header-search.spec.mjs`, `header-search-navigation.spec.mjs`, `ui-driver.mjs` (helper tìm kiếm).
