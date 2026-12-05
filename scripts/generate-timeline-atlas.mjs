// Generates assets/data/timeline-atlas-example.json: a Timeline project whose outermost group frames
// are the Timeline chips, node boards (one with its own Mind Map, one with nested groups) and a
// reference arrow.
import fs from 'node:fs/promises';
import { stage } from '../assets/js/json/validator.js';
import { convertMind } from '../assets/js/graph/convert-mind.js';
import { documentText } from '../assets/js/graph/html-document.js';

const OUT = 'assets/data/timeline-atlas-example.json';
const CREATED = '2026-11-20T09:00:00.000Z';
const PAPER = { yellow: '#FFF2B0', green: '#E3EFE8', blue: '#E8F0FB', rose: '#F4E4EF' };
const BORDER = '#B8B488';
const TEXT = '#23332D';
// One custom status next to the built-ins, used only by notes that have no other stored status.
const REVIEW_STATUS = 'status-review';
const REVIEW_TOPICS = new Set(['paging', 'version']);

// Document builders (html-bs5 components).
const node = (tag, children, cls) => ({
  tag,
  attributes: cls ? { class: cls } : {},
  children: Array.isArray(children) ? children : [children],
});
const h = (level, text) => node('h' + level, text);
const p = (text) => node('p', text);
const list = (tag, items) =>
  node(
    tag,
    items.map((item) => node('li', item)),
  );
const ul = (items) => list('ul', items);
const ol = (items) => list('ol', items);
const alert = (kind, text) => node('div', text, 'alert alert-' + kind);
const table = (head, rows) =>
  node(
    'table',
    [
      node(
        'thead',
        node(
          'tr',
          head.map((cell) => node('th', cell)),
        ),
      ),
      node(
        'tbody',
        rows.map((row) =>
          node(
            'tr',
            row.map((cell) => node('td', cell)),
          ),
        ),
      ),
    ],
    'table table-bordered table-sm',
  );

/** @param {object} spec */
function card(spec) {
  const {
    id,
    title,
    summary,
    tags = [],
    x,
    y,
    color = PAPER.yellow,
    body,
    status,
    schedule,
    comment,
    owner,
  } = spec;
  const components = [h(1, title), ...body];
  const extensions = {
    'card-atlas:typography': { title: { fontSize: 20 }, summary: { fontSize: 14 } },
    'card-atlas:document': { version: 1, format: 'html-bs5', components },
  };
  if (status) extensions['card-atlas:status'] = { value: status };
  if (schedule) extensions['card-atlas:schedule'] = schedule;
  if (comment)
    extensions['card-atlas:comments'] = {
      version: 1,
      items: [{ id: id + '-c0', createdAt: comment.at ?? CREATED, text: comment.text }],
    };
  if (owner) extensions['card-atlas:owner'] = { nodeId: owner };
  return {
    id,
    title,
    summary,
    type: 'note',
    tags,
    position: { x, y },
    size: { width: 260, height: 260 },
    style: { backgroundColor: color, textColor: TEXT, borderColor: BORDER },
    content: documentText({ components }),
    extensions,
  };
}

const range = (start, end) => ({ start, end });
const point = (start) => ({ start });

// --- Project board -------------------------------------------------------------------------
const col = (n) => n * 380;
// Tall enough for group frames (60px above, 28px around, +60px per nesting level) not to touch.
const row = (n) => n * 560;
const root = 'ta-root';

const projectCards = [
  card({
    id: root,
    title: 'Lộ trình học Kiến trúc phần mềm',
    summary: 'Tám tuần đi từ nền tảng, thực hành đến dự án cuối.',
    tags: ['lộ-trình'],
    x: col(0),
    y: row(1),
    status: 'in-progress',
    schedule: range('2026-12-07', '2027-01-29'),
    body: [
      h(2, 'Mục tiêu'),
      p('Đọc và vẽ được kiến trúc một hệ thống thật, rồi viết tài liệu cho nó.'),
      h(2, 'Ba giai đoạn'),
      ol([
        'Nền tảng: HTTP, đọc mã nguồn, vẽ sơ đồ',
        'Thực hành: API, dữ liệu, review',
        'Dự án cuối: tài liệu, demo',
      ]),
    ],
  }),
  card({
    id: 'ta-phase-1',
    title: 'Giai đoạn 1 · Nền tảng',
    summary: 'Hiểu cách các hệ thống nói chuyện với nhau.',
    tags: ['giai-đoạn'],
    x: col(1),
    y: row(0),
    color: PAPER.green,
    status: 'done',
    schedule: range('2026-12-07', '2026-12-18'),
    body: [
      h(2, 'Nội dung'),
      p('Ba việc nhỏ làm nền cho mọi bài sau: giao thức, mã nguồn và sơ đồ.'),
      alert('success', 'Giai đoạn đã hoàn thành đúng hạn.'),
    ],
  }),
  card({
    id: 'ta-phase-2',
    title: 'Giai đoạn 2 · Thực hành',
    summary: 'Thiết kế API, dữ liệu và buổi review chéo.',
    tags: ['giai-đoạn'],
    x: col(1),
    y: row(1),
    color: PAPER.blue,
    status: 'in-progress',
    schedule: range('2026-12-21', '2027-01-08'),
    body: [
      h(2, 'Nội dung'),
      p('Áp dụng kiến thức vào một dịch vụ nhỏ và nhờ bạn học review.'),
      alert('info', 'Việc "Thiết kế dữ liệu" đang bị chặn, xem bình luận của note đó.'),
    ],
  }),
  card({
    id: 'ta-phase-3',
    title: 'Giai đoạn 3 · Dự án cuối',
    summary: 'Viết tài liệu, cân nhắc bản di động và demo.',
    tags: ['giai-đoạn'],
    x: col(1),
    y: row(2),
    color: PAPER.rose,
    status: 'new',
    schedule: range('2027-01-11', '2027-01-29'),
    body: [
      h(2, 'Nội dung'),
      p('Gói kiến thức thành bộ tài liệu và trình bày kết quả.'),
      ul(['Bộ tài liệu kiến trúc', 'Bản di động (đã hủy)', 'Buổi demo ngày 29/01']),
    ],
  }),
  card({
    id: 'ta-p1-http',
    title: 'Nắm vững HTTP',
    summary: 'Phương thức, mã trạng thái và header.',
    tags: ['http'],
    x: col(2),
    y: row(0),
    color: PAPER.green,
    status: 'done',
    schedule: point('2026-12-07'),
    body: [
      h(2, 'Cần nhớ'),
      table(
        ['Mã', 'Ý nghĩa'],
        [
          ['200', 'Thành công'],
          ['404', 'Không tìm thấy'],
          ['429', 'Quá nhiều yêu cầu'],
        ],
      ),
    ],
  }),
  card({
    id: 'ta-p1-codebase',
    title: 'Đọc một codebase thật',
    summary: 'Tìm điểm vào, các module chính và luồng dữ liệu.',
    tags: ['mã-nguồn'],
    x: col(3),
    y: row(0),
    color: PAPER.green,
    status: 'done',
    schedule: range('2026-12-08', '2026-12-14'),
    comment: { text: 'Chọn dự án nhỏ thì dễ theo dõi hơn: mất hai buổi thay vì cả tuần.' },
    body: [
      h(2, 'Cách đọc'),
      ol([
        'Mở tệp khởi động',
        'Lần theo một yêu cầu từ đầu đến cuối',
        'Ghi lại tên module vào sơ đồ',
      ]),
    ],
  }),
  card({
    id: 'ta-p1-diagram',
    title: 'Vẽ sơ đồ ngữ cảnh',
    summary: 'Một trang cho thấy hệ thống và những gì xung quanh.',
    tags: ['sơ-đồ'],
    x: col(4),
    y: row(0),
    color: PAPER.green,
    status: 'done',
    schedule: point('2026-12-18'),
    body: [
      h(2, 'Gồm'),
      ul(['Người dùng và vai trò', 'Hệ thống đang xét', 'Dịch vụ bên ngoài']),
      p('Sơ đồ này là tài liệu tham khảo cho bộ tài liệu ở giai đoạn 3.'),
    ],
  }),
  card({
    id: 'ta-p2-api',
    title: 'Thiết kế API',
    summary: 'Board con có Mind Map riêng cho các quyết định API.',
    tags: ['api', 'board-con'],
    x: col(2),
    y: row(1),
    color: PAPER.blue,
    status: 'in-progress',
    schedule: range('2026-12-21', '2027-01-01'),
    body: [
      h(2, 'Bên trong'),
      p('Mở board của note này để xem Mind Map về URL, trạng thái, phân trang và phiên bản.'),
      alert('info', 'Board con chỉ hiện khi bạn mở nó từ Timeline hoặc Xem tất cả.'),
    ],
  }),
  card({
    id: 'ta-p2-data',
    title: 'Thiết kế dữ liệu',
    summary: 'Bảng, khóa và chỉ mục cho dịch vụ mẫu.',
    tags: ['dữ-liệu'],
    x: col(3),
    y: row(1),
    color: PAPER.blue,
    status: 'blocked',
    schedule: range('2026-12-24', '2027-01-05'),
    comment: { text: 'Đang chờ dữ liệu mẫu từ nhóm bên cạnh, dự kiến có đầu tuần sau.' },
    body: [
      h(2, 'Thực thể'),
      table(
        ['Bảng', 'Khóa chính'],
        [
          ['users', 'id'],
          ['orders', 'id'],
        ],
      ),
      alert('warning', 'Đang bị chặn bởi dữ liệu mẫu.'),
    ],
  }),
  card({
    id: 'ta-p2-review',
    title: 'Review chéo kiến trúc',
    summary: 'Đổi bài với bạn học và nhận góp ý có cấu trúc.',
    tags: ['review'],
    x: col(4),
    y: row(1),
    color: PAPER.blue,
    status: 'in-progress',
    schedule: range('2027-01-04', '2027-01-08'),
    body: [
      h(2, 'Hai lượt'),
      p(
        'Mỗi lượt là một note con có ngày riêng; ba note nằm trong nhóm con “Review chéo” bên trong nhóm giai đoạn.',
      ),
    ],
  }),
  card({
    id: 'ta-p2-review-a',
    title: 'Lượt review A',
    summary: 'Góp ý về ranh giới module.',
    tags: ['review'],
    x: col(5),
    y: row(1),
    color: PAPER.blue,
    status: 'in-progress',
    schedule: range('2027-01-04', '2027-01-05'),
    body: [h(2, 'Câu hỏi'), ul(['Ranh giới module đã rõ chưa?', 'Phụ thuộc nào có thể bỏ?'])],
  }),
  card({
    id: 'ta-p2-review-b',
    title: 'Lượt review B',
    summary: 'Góp ý về dữ liệu và API.',
    tags: ['review'],
    x: col(6),
    y: row(1),
    color: PAPER.blue,
    status: 'new',
    schedule: range('2027-01-06', '2027-01-08'),
    body: [h(2, 'Câu hỏi'), ul(['API có nhất quán không?', 'Chỉ mục đã đủ cho truy vấn chính?'])],
  }),
  card({
    id: 'ta-p3-docs',
    title: 'Bộ tài liệu kiến trúc',
    summary: 'Board con có các nhóm lồng nhau và mũi tên vào nhóm.',
    tags: ['tài-liệu', 'board-con'],
    x: col(2),
    y: row(2),
    color: PAPER.rose,
    status: 'new',
    schedule: range('2027-01-11', '2027-01-22'),
    body: [
      h(2, 'Bên trong'),
      p('Board gồm sơ đồ ngữ cảnh, sơ đồ container, ADR, runbook và checklist.'),
      alert('info', 'Mở board để xem nhóm "Bộ tài liệu" và nhóm con "Sơ đồ".'),
    ],
  }),
  card({
    id: 'ta-p3-mobile',
    title: 'Bản di động',
    summary: 'Đã hủy: ngoài phạm vi khóa học.',
    tags: ['di-động'],
    x: col(3),
    y: row(2),
    color: PAPER.rose,
    status: 'cancelled',
    schedule: range('2027-01-15', '2027-01-22'),
    comment: { text: 'Hủy vì thiếu thời gian, để lại làm ý tưởng mở rộng.' },
    body: [
      h(2, 'Lý do hủy'),
      p('Khóa học tập trung vào kiến trúc dịch vụ, không phải ứng dụng khách.'),
    ],
  }),
  card({
    id: 'ta-p3-demo',
    title: 'Buổi demo cuối khóa',
    summary: 'Trình bày kiến trúc trong 15 phút.',
    tags: ['demo'],
    x: col(4),
    y: row(2),
    color: PAPER.rose,
    status: 'new',
    schedule: point('2027-01-29'),
    body: [
      h(2, 'Chuẩn bị'),
      ul(['Ba sơ đồ chính', 'Một quyết định đáng nhớ', 'Câu hỏi cho người nghe']),
    ],
  }),
  card({
    id: 'ta-later',
    title: 'Ý tưởng mở rộng',
    summary: 'Những việc chưa có ngày, để dành sau.',
    tags: ['ý-tưởng'],
    x: col(0),
    y: row(2),
    body: [h(2, 'Có thể làm sau'), ul(['Bản di động', 'Thêm kiểm thử tải', 'Viết bài chia sẻ'])],
  }),
  card({
    id: 'ta-guide',
    title: 'Thử nhanh',
    summary: 'Bảy thao tác để khám phá Timeline, nhóm, board con và Xem tất cả.',
    tags: ['hướng-dẫn'],
    x: col(0),
    y: row(0),
    body: [
      h(2, 'Bảy thao tác thử'),
      ol([
        'Trên Timeline, mở danh sách "Tất cả trạng thái" / "All statuses", chọn "Bị chặn" / "Blocked", rồi chọn lại "Tất cả trạng thái" / "All statuses" để bỏ lọc.',
        'Bấm chip nhóm "Giai đoạn 2 · Thực hành" để làm nổi bật các note của nhóm, rồi bấm "Tất cả" / "All" để bỏ làm nổi bật.',
        'Bấm "Note Board" trên thanh công cụ: mỗi khung nhóm ngoài cùng là một chip trên Timeline, nhóm con "Review chéo" chỉ là chú thích, và mũi tên từ "Ý tưởng mở rộng" vào nhóm "Giai đoạn 3 · Dự án cuối" làm note đó thành thành viên của nhóm. Mục "Nhóm Timeline" / "Timeline group" trong thư viện phần tử tạo một note trong nhóm mới.',
        'Bấm "Mở board" / "Open board" ở note "Thiết kế API", rồi bấm nút "Mind Map" trên thanh công cụ để xem sơ đồ các quyết định.',
        'Bấm "Timeline" ở dòng đường dẫn phía trên tiêu đề board (hoặc nút Timeline trên thanh công cụ) để trở về.',
        'Bấm "Xem tất cả" / "View all" để thấy mọi board con cạnh nhau.',
        'Bấm tiêu đề Timeline để sửa tên và mô tả, rồi bấm "Áp dụng" / "Apply".',
      ]),
    ],
  }),
];

let rel = 0;
const relation = (source, target) => ({
  id: 'ta-r' + rel++,
  source,
  target,
  label: '',
  description: '',
  type: 'default',
  style: { color: '#64748b', line: 'solid', arrow: 'end' },
});

const projectRelations = [
  ...['ta-phase-1', 'ta-phase-2', 'ta-phase-3', 'ta-later', 'ta-guide'].map((id) =>
    relation(root, id),
  ),
  ...['ta-p1-http', 'ta-p1-codebase', 'ta-p1-diagram'].map((id) => relation('ta-phase-1', id)),
  ...['ta-p2-api', 'ta-p2-data', 'ta-p2-review'].map((id) => relation('ta-phase-2', id)),
  ...['ta-p3-docs', 'ta-p3-mobile', 'ta-p3-demo'].map((id) => relation('ta-phase-3', id)),
  relation('ta-p2-review', 'ta-p2-review-a'),
  relation('ta-p2-review', 'ta-p2-review-b'),
];

// --- Board of ta-p2-api (with its own Mind Map) --------------------------------------------
const apiTopics = [
  ['urls', 'URL theo tài nguyên', 'Danh từ số nhiều, không động từ.', ['/orders', '/orders/42']],
  [
    'status',
    'Mã trạng thái',
    'Dùng đúng mã thay vì luôn trả 200.',
    ['201 khi tạo mới', '422 khi dữ liệu sai'],
  ],
  [
    'paging',
    'Phân trang',
    'Giới hạn kết quả mỗi lần gọi.',
    ['limit và cursor', 'Trả về nextCursor'],
  ],
  [
    'version',
    'Phiên bản',
    'Đổi tương thích phải có phiên bản mới.',
    ['Tiền tố /v1', 'Giữ bản cũ 6 tháng'],
  ],
];
const apiCards = [
  card({
    id: 'ta-p2-api-root',
    title: 'Bản đồ API',
    summary: 'Bốn quyết định cho API của dịch vụ mẫu.',
    tags: ['api'],
    x: 380,
    y: 0,
    owner: 'ta-p2-api',
    body: [
      h(2, 'Quyết định'),
      p('Bốn nhánh dưới đây là những lựa chọn cần chốt trước khi viết mã.'),
    ],
  }),
  ...apiTopics.map(([key, title, summary, items], i) =>
    card({
      id: 'ta-p2-api-' + key,
      title,
      summary,
      tags: ['api'],
      x: i * 380,
      y: 400,
      color: PAPER.blue,
      owner: 'ta-p2-api',
      status: REVIEW_TOPICS.has(key) ? REVIEW_STATUS : undefined,
      body: [h(2, 'Ví dụ'), ul(items)],
    }),
  ),
];
const apiRelations = apiTopics.map(([key]) => relation('ta-p2-api-root', 'ta-p2-api-' + key));

// --- Board of ta-p3-docs (nested groups and a group arrow) ---------------------------------
// Keeps the group frames clear of the board header that covers the top-left corner.
const DOCS_OFFSET = 160;
const docsCards = [
  [
    'context',
    'Sơ đồ ngữ cảnh',
    'Hệ thống và các bên liên quan.',
    PAPER.rose,
    DOCS_OFFSET,
    DOCS_OFFSET,
    [h(2, 'Gồm'), ul(['Người dùng', 'Hệ thống', 'Dịch vụ ngoài'])],
  ],
  [
    'container',
    'Sơ đồ container',
    'Các thành phần triển khai được.',
    PAPER.rose,
    380 + DOCS_OFFSET,
    DOCS_OFFSET,
    [h(2, 'Gồm'), ul(['API', 'Cơ sở dữ liệu', 'Hàng đợi'])],
  ],
  [
    'adr',
    'ADR',
    'Ghi lại từng quyết định kiến trúc.',
    PAPER.yellow,
    DOCS_OFFSET,
    380 + DOCS_OFFSET,
    [
      h(2, 'Mẫu'),
      table(
        ['Mục', 'Nội dung'],
        [
          ['Bối cảnh', 'Vì sao cần chọn'],
          ['Quyết định', 'Chọn gì'],
          ['Hệ quả', 'Đánh đổi'],
        ],
      ),
    ],
  ],
  [
    'runbook',
    'Runbook',
    'Cách xử lý sự cố thường gặp.',
    PAPER.yellow,
    380 + DOCS_OFFSET,
    380 + DOCS_OFFSET,
    [
      h(2, 'Khi API chậm'),
      ol(['Kiểm tra bảng điều khiển', 'Xem truy vấn chậm', 'Tăng bộ nhớ đệm']),
    ],
  ],
  [
    'checklist',
    'Checklist trước demo',
    'Đọc lại trước ngày 29/01.',
    PAPER.green,
    // Bottom-left of the groups, so the empty top-left corner sits under the board header.
    -720,
    380 + DOCS_OFFSET + 300,
    [
      h(2, 'Kiểm tra'),
      ul(['Sơ đồ khớp mã nguồn', 'ADR đã có người duyệt', 'Runbook chạy thử được']),
      alert('success', 'Mũi tên của note này trỏ vào nhóm "Bộ tài liệu".'),
    ],
  ],
].map(([key, title, summary, color, x, y, body]) =>
  card({
    id: 'ta-p3-docs-' + key,
    title,
    summary,
    tags: ['tài-liệu'],
    x,
    y,
    color,
    owner: 'ta-p3-docs',
    body,
  }),
);

// Project-board groups: each outermost one is a Timeline chip; ta-g-review is only an annotation.
const phaseGroups = [
  ['ta-g-phase-1', 'ta-phase-1', ['ta-p1-http', 'ta-p1-codebase', 'ta-p1-diagram']],
  ['ta-g-phase-2', 'ta-phase-2', ['ta-p2-api', 'ta-p2-data']],
  ['ta-g-phase-3', 'ta-phase-3', ['ta-p3-docs', 'ta-p3-mobile', 'ta-p3-demo']],
].map(([id, phaseId, members]) => {
  const phase = projectCards.find((c) => c.id === phaseId);
  return { id, title: phase.title, description: phase.summary, cardIds: [phaseId, ...members] };
});
phaseGroups[2].links = [{ id: 'ta-g-phase-3-link', source: 'ta-later' }];
const reviewGroup = {
  id: 'ta-g-review',
  title: 'Review chéo',
  description: 'Hai lượt review nằm trong giai đoạn 2.',
  parentId: 'ta-g-phase-2',
  cardIds: ['ta-p2-review', 'ta-p2-review-a', 'ta-p2-review-b'],
};

const groups = [
  ...phaseGroups,
  reviewGroup,
  {
    id: 'ta-g-docs',
    title: 'Bộ tài liệu',
    description: 'Mọi tài liệu cần nộp cuối khóa.',
    cardIds: ['ta-p3-docs-adr', 'ta-p3-docs-runbook'],
    links: [{ id: 'ta-g-docs-link', source: 'ta-p3-docs-checklist' }],
  },
  {
    id: 'ta-g-diagrams',
    title: 'Sơ đồ',
    description: 'Hai sơ đồ nền của bộ tài liệu.',
    parentId: 'ta-g-docs',
    cardIds: ['ta-p3-docs-context', 'ta-p3-docs-container'],
  },
];
const docsRelations = [relation('ta-p3-docs-context', 'ta-p3-docs-container')];

// --- Assemble ------------------------------------------------------------------------------
let project = {
  version: '1.0',
  metadata: {
    title: 'Lộ trình học Kiến trúc phần mềm',
    description: 'Dự án mẫu đầy đủ về Timeline: nhóm, board con, Mind Map và nhóm lồng nhau.',
  },
  canvas: { zoom: 1, position: { x: 0, y: 0 } },
  cards: [...projectCards, ...apiCards, ...docsCards],
  relations: [...projectRelations, ...apiRelations, ...docsRelations],
  extensions: {
    'card-atlas:timeline': {
      version: 1,
      title: 'Lộ trình học Kiến trúc phần mềm',
      description:
        'Mở note “Thử nhanh” trong “Chưa xếp lịch” để bắt đầu. Mỗi khung nhóm ngoài cùng trên Note Board là một chip nhóm. Ví dụ đầy đủ: lịch theo ngày, trạng thái, bình luận, nhóm từ khung nhóm trên board, board con có Mind Map và nhóm lồng nhau.',
    },
    'card-atlas:groups': { groups },
    'card-atlas:statuses': {
      items: [
        { id: 'new', color: 'blue' },
        { id: 'in-progress', color: 'amber' },
        { id: 'done', color: 'green' },
        { id: 'blocked', color: 'red' },
        { id: 'cancelled', color: 'slate' },
        { id: REVIEW_STATUS, label: 'Review', color: 'violet' },
      ],
    },
  },
};

project = convertMind(project, root, null).project;
project = convertMind(project, 'ta-p2-api-root', 'ta-p2-api').project;
// Added after the conversion so it stays a reference rather than a branch.
project.relations.push(relation('ta-p1-diagram', 'ta-p3-docs'));

const text = JSON.stringify(project, null, 2) + '\n';
const staged = stage(text);
if (staged.errors.length) throw new Error(JSON.stringify(staged.errors, null, 2));
await fs.writeFile(OUT, text);
console.log('Wrote ' + OUT + ' (' + project.cards.length + ' cards)');
