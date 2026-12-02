// Generates the project-plan example (Timeline, three phase groups, one node board) and its blank
// template, plus their gallery previews.
import {
  PAPER,
  alert,
  group,
  guideNote,
  h,
  note,
  ol,
  p,
  project,
  relation,
  svg,
  table,
  ul,
  writePreview,
  writeProject,
} from './example-kit.mjs';

const DATA_DIR = 'assets/data/templates/';
const IMAGE_DIR = 'assets/images/templates/';
const COL = 380;
// Tall enough for the 60px frame header and 28px padding of one phase row not to touch the next.
const ROW = 560;
// Notes outside the frames sit right of the three-column phase rows.
const SIDE_X = 3 * COL + 140;

const range = (start, end) => ({ start, end });
const point = (start) => ({ start });
/** Lays specs out as one row of the project board and builds the notes. */
const row = (index, specs) => specs.map((spec, i) => note({ ...spec, x: i * COL, y: index * ROW }));
const chain = (prefix, ids, label = '') =>
  ids.slice(1).map((id, i) => relation(ids[i], id, { id: `${prefix}-seq-${i + 1}`, label }));

// --- project-plan ------------------------------------------------------------------------
const discover = row(0, [
  {
    id: 'pp-kickoff',
    title: 'Họp khởi động',
    summary: 'Chốt mục tiêu, ngân sách và người phụ trách.',
    tags: ['giai-đoạn-1'],
    status: 'done',
    schedule: point('2027-01-04'),
    color: PAPER.green,
    body: [
      h(2, 'Kết quả'),
      ul(['Mục tiêu: bán hàng online trong 10 tuần', 'Nhóm 4 người, mỗi người một mảng']),
    ],
  },
  {
    id: 'pp-research',
    title: 'Khảo sát khách hàng',
    summary: 'Phỏng vấn 8 khách quen về cách họ mua hàng.',
    tags: ['giai-đoạn-1'],
    status: 'done',
    schedule: range('2027-01-04', '2027-01-15'),
    body: [
      h(2, 'Cách làm'),
      ol(['Chọn 8 khách quen', 'Hỏi 5 câu giống nhau', 'Ghi lại nhu cầu lặp lại']),
    ],
  },
  {
    id: 'pp-scope',
    title: 'Chốt phạm vi',
    summary: 'Danh sách tính năng bản đầu và phần để sau.',
    tags: ['giai-đoạn-1'],
    status: 'done',
    schedule: range('2027-01-11', '2027-01-22'),
    body: [
      h(2, 'Bản đầu'),
      ul(['Danh mục và trang sản phẩm', 'Giỏ hàng và thanh toán', 'Trang quản trị đơn hàng']),
    ],
  },
]);

const build = row(1, [
  {
    id: 'pp-design',
    title: 'Thiết kế giao diện',
    summary: 'Ba màn hình chính, mỗi màn hình một note trong board.',
    tags: ['giai-đoạn-2'],
    status: 'in-progress',
    schedule: range('2027-01-25', '2027-02-12'),
    color: PAPER.blue,
    body: [
      h(2, 'Màn hình cần thiết kế'),
      p('Mở board của note này để xem từng màn hình: trang chủ, sản phẩm, thanh toán.'),
    ],
  },
  {
    id: 'pp-build',
    title: 'Xây dựng cửa hàng',
    summary: 'Lập trình trang sản phẩm, giỏ hàng và trang quản trị.',
    tags: ['giai-đoạn-2'],
    status: 'in-progress',
    schedule: range('2027-02-01', '2027-03-05'),
    body: [h(2, 'Thứ tự làm'), ol(['Danh mục và trang sản phẩm', 'Giỏ hàng', 'Trang quản trị'])],
  },
  {
    id: 'pp-payment',
    title: 'Tích hợp thanh toán',
    summary: 'Nối cổng thanh toán, đang chờ hồ sơ doanh nghiệp.',
    tags: ['giai-đoạn-2'],
    status: 'blocked',
    schedule: range('2027-02-15', '2027-03-05'),
    comments: ['Cổng thanh toán chưa duyệt hồ sơ; hỏi lại ngày 22/02, nếu trễ dùng chuyển khoản.'],
    color: PAPER.rose,
    body: [
      h(2, 'Đang chờ'),
      alert('warning', 'Chưa có khóa API nên chưa thể thử thanh toán thật.'),
    ],
  },
]);

const launch = row(2, [
  {
    id: 'pp-test',
    title: 'Kiểm thử trước ra mắt',
    summary: 'Chạy thử toàn bộ luồng mua hàng trên ba trình duyệt.',
    tags: ['giai-đoạn-3'],
    schedule: range('2027-03-08', '2027-03-12'),
    body: [
      h(2, 'Danh sách kiểm'),
      ul(['Đặt hàng từ đầu đến cuối', 'Thanh toán thử', 'Xem trên điện thoại']),
    ],
  },
  {
    id: 'pp-launch',
    title: 'Ra mắt',
    summary: 'Mở website cho khách và báo tin tới khách quen.',
    tags: ['giai-đoạn-3'],
    schedule: point('2027-03-15'),
    color: PAPER.green,
    body: [h(2, 'Mốc ra mắt'), p('Ngày mở cửa chính thức; mọi việc trước đó phải xong.')],
  },
  {
    id: 'pp-measure',
    title: 'Đo kết quả tuần đầu',
    summary: 'Xem đơn hàng, lỗi và phản hồi để chỉnh nhanh.',
    tags: ['giai-đoạn-3'],
    schedule: range('2027-03-15', '2027-03-26'),
    body: [
      h(2, 'Chỉ số'),
      table(
        ['Chỉ số', 'Mục tiêu'],
        [
          ['Đơn hàng', '20'],
          ['Lỗi thanh toán', '0'],
        ],
      ),
    ],
  },
]);

const DESIGN_SCREENS = [
  ['home', 'Trang chủ', 'Banner, danh mục nổi bật và sản phẩm mới.'],
  ['product', 'Trang sản phẩm', 'Ảnh lớn, giá, nút thêm vào giỏ.'],
  ['checkout', 'Thanh toán', 'Một trang, ba bước: giao hàng, thanh toán, xác nhận.'],
];
const designBoard = DESIGN_SCREENS.map(([key, title, summary], i) =>
  note({
    id: 'pp-design-' + key,
    title,
    summary,
    tags: ['thiết-kế'],
    x: i * COL,
    y: 0,
    color: PAPER.blue,
    owner: 'pp-design',
    body: [h(2, 'Nội dung chính'), p(summary)],
  }),
);

const side = [
  note({
    id: 'pp-risks',
    title: 'Rủi ro ra mắt',
    summary: 'Những việc có thể làm trễ ngày ra mắt và cách phòng.',
    tags: ['rủi-ro'],
    x: SIDE_X,
    y: 2 * ROW,
    color: PAPER.rose,
    body: [
      h(2, 'Rủi ro chính'),
      ul([
        'Cổng thanh toán duyệt hồ sơ trễ',
        'Ảnh sản phẩm chưa đủ',
        'Lỗi hiển thị trên điện thoại',
      ]),
    ],
  }),
  note({
    id: 'pp-later',
    title: 'Ý tưởng để sau',
    summary: 'Mã giảm giá, đánh giá sản phẩm, ứng dụng di động.',
    tags: ['để-sau'],
    x: SIDE_X,
    y: 0,
    body: [h(2, 'Chưa làm ngay'), ul(['Mã giảm giá', 'Đánh giá sản phẩm', 'Ứng dụng di động'])],
  }),
  guideNote({
    id: 'pp-guide',
    summary: 'Chuyển sang Note Board, bấm ↗ ở note này để đọc sáu bước thử Timeline.',
    x: SIDE_X,
    y: ROW,
    steps: [
      'Trong ô lọc đang hiện “Tất cả trạng thái”, chọn “Bị chặn” để thấy việc đang vướng; chọn lại “Tất cả trạng thái” để quay về.',
      'Bấm chip nhóm “Giai đoạn 2 · Xây dựng” để làm nổi bật các note của giai đoạn đó.',
      'Bấm “Mở board” ở dòng “Thiết kế giao diện” để xem ba màn hình bên trong, rồi bấm chữ “Timeline” ở đầu dòng đường dẫn board để quay lại.',
      'Bấm “Xem tất cả” để xem mọi note gom theo board của từng note Timeline.',
      'Bấm vào tiêu đề Timeline để sửa tiêu đề và mô tả.',
      'Mở “Thư viện note” ở thanh bên và bấm một mục để thêm note vào cuối Timeline.',
    ],
  }),
];

const planGroups = [
  group({
    id: 'pp-g-discover',
    title: 'Giai đoạn 1 · Khảo sát',
    description: 'Hiểu khách hàng và chốt phạm vi trước khi làm.',
    cardIds: discover.map((card) => card.id),
    style: { backgroundColor: '#E3EFE8' },
  }),
  group({
    id: 'pp-g-build',
    title: 'Giai đoạn 2 · Xây dựng',
    description: 'Thiết kế, lập trình và nối thanh toán.',
    cardIds: build.map((card) => card.id),
    style: { backgroundColor: '#E8F0FB' },
  }),
  group({
    id: 'pp-g-launch',
    title: 'Giai đoạn 3 · Ra mắt',
    description: 'Kiểm thử, mở cửa và đo kết quả tuần đầu.',
    cardIds: launch.map((card) => card.id),
    style: { backgroundColor: '#FFF1DF' },
    links: [{ id: 'pp-g-launch-link', source: 'pp-risks' }],
    status: 'new',
  }),
];

const TIMELINE_TITLE = 'Ra mắt website cửa hàng';
const plan = project({
  title: TIMELINE_TITLE,
  description: 'Kế hoạch mẫu theo Timeline: ba giai đoạn, trạng thái, board thiết kế và rủi ro.',
  cards: [...discover, ...build, ...launch, ...side, ...designBoard],
  relations: [
    ...chain(
      'pp',
      [...discover, ...build, ...launch].map((card) => card.id),
      'tiếp theo',
    ),
    ...chain(
      'pp-design',
      designBoard.map((card) => card.id),
    ),
  ],
  groups: planGroups,
  timeline: {
    title: TIMELINE_TITLE,
    description:
      'Bắt đầu: bấm nút “Note Board” trên thanh công cụ rồi bấm ↗ ở note “Thử nhanh”. Ba giai đoạn trong 10 tuần, từ 04/01 đến 26/03/2027: khảo sát, xây dựng rồi ra mắt. Mỗi chip nhóm là một giai đoạn.',
  },
});

// --- project-plan-blank ----------------------------------------------------------------------
const BLANK_SUMMARY = '[Việc cần làm và người phụ trách]';
const blank = (id, title, x, y, extra = {}) =>
  note({
    id,
    title,
    summary: BLANK_SUMMARY,
    x,
    y,
    body: [h(2, '[Chi tiết]'), p('[Mô tả việc cần làm]')],
    ...extra,
  });

const blankCards = [
  blank('ppb-1-1', '[Việc 1.1]', 0, 0),
  blank('ppb-1-2', '[Việc 1.2]', COL, 0),
  blank('ppb-2-1', '[Việc có nhiều bước]', 0, ROW),
  blank('ppb-2-2', '[Việc 2.2]', COL, ROW),
  blank('ppb-3-1', '[Mốc hoàn thành]', 0, 2 * ROW, { color: PAPER.green }),
  blank('ppb-2-1-a', '[Bước 1]', 0, 0, { owner: 'ppb-2-1', color: PAPER.blue }),
  blank('ppb-2-1-b', '[Bước 2]', COL, 0, { owner: 'ppb-2-1', color: PAPER.blue }),
  guideNote({
    id: 'ppb-guide',
    title: 'Cách điền mẫu',
    summary: 'Chuyển sang Note Board, bấm ↗ ở note này để đọc sáu bước điền mẫu.',
    x: 2 * COL + 140,
    y: 0,
    steps: [
      'Bấm vào tiêu đề Timeline để đổi tên dự án và mô tả mục tiêu, thời hạn.',
      'Bấm biểu tượng lịch ở một dòng note để đặt ngày bắt đầu và kết thúc.',
      'Vào Note Board, bấm “Sửa nhóm” trên khung để đổi tên giai đoạn.',
      'Bấm “Mở board” ở note “[Việc có nhiều bước]” để điền các bước bên trong.',
      'Mở “Thư viện note” ở thanh bên để thêm note mới vào cuối Timeline.',
      'Tìm “[” trong ô “Tìm note” để thấy các note còn chưa điền, rồi xóa note hướng dẫn này khi xong.',
    ],
  }),
];
const blankGroup = (n, cardIds) =>
  group({
    id: `ppb-g-${n}`,
    title: `[Giai đoạn ${n}]`,
    description: '[Kết quả cần có khi xong giai đoạn]',
    cardIds,
  });
const blankProject = project({
  title: '[Tên dự án]',
  description: '[Mục tiêu dự án trong một câu]',
  cards: blankCards,
  relations: [
    relation('ppb-1-1', 'ppb-1-2', { id: 'ppb-r-1', label: 'tiếp theo' }),
    relation('ppb-2-1-a', 'ppb-2-1-b', { id: 'ppb-r-2', label: 'tiếp theo' }),
  ],
  groups: [
    blankGroup(1, ['ppb-1-1', 'ppb-1-2']),
    blankGroup(2, ['ppb-2-1', 'ppb-2-2']),
    blankGroup(3, ['ppb-3-1']),
  ],
  timeline: {
    title: '[Tên dự án]',
    description:
      'Bắt đầu: bấm nút “Note Board” trên thanh công cụ rồi bấm ↗ ở note “Cách điền mẫu”. [Mục tiêu và thời hạn của dự án]',
  },
});

// --- previews ----------------------------------------------------------------------------
const PHASE_X = [12, 142, 272];
const PHASE_W = 116;
const PHASE_Y = 44;
const PHASE_H = 188;
const TILE_TOP = 66;
const TILE_STEP = 52;
const ARROW_Y = 138;
const FOOTER_BASELINE = 268;
const FOOTER_LINE_STEP = 18;
// The kit draws 11px labels; previews are shown at about 400px wide, so text is bumped to 13px.
const readable = (fragment) => fragment.replaceAll('font-size="11"', 'font-size="13"');
const phasePreview = ({ title, phases, tiles, footer }, papers, placeholder) => [
  readable(svg.label(12, 24, title)),
  ...phases.flatMap((name, i) => [
    readable(svg.frame(PHASE_X[i], PHASE_Y, PHASE_W, PHASE_H, name)),
    ...Array.from({ length: tiles[i] }, (_, n) =>
      readable(
        svg.tile(
          PHASE_X[i] + 10,
          TILE_TOP + n * TILE_STEP,
          PHASE_W - 20,
          papers[(i + n) % papers.length],
          { placeholder },
        ),
      ),
    ),
  ]),
  svg.arrow(PHASE_X[0] + PHASE_W + 2, ARROW_Y, PHASE_X[1] - 2, ARROW_Y),
  svg.arrow(PHASE_X[1] + PHASE_W + 2, ARROW_Y, PHASE_X[2] - 2, ARROW_Y),
  ...[footer]
    .flat()
    .map((line, i, lines) =>
      readable(svg.label(12, FOOTER_BASELINE - (lines.length - 1 - i) * FOOTER_LINE_STEP, line)),
    ),
];

await writeProject(DATA_DIR + 'project-plan.json', plan);
await writeProject(DATA_DIR + 'project-plan-blank.json', blankProject);
await writePreview(
  IMAGE_DIR + 'project-plan.svg',
  phasePreview(
    {
      title: 'Timeline · Ra mắt website',
      phases: ['Khảo sát', 'Xây dựng', 'Ra mắt'],
      tiles: [3, 3, 3],
      footer: ['Chưa xếp lịch:', 'Thử nhanh · Ý tưởng · Rủi ro · Thành phần Detail'],
    },
    [PAPER.yellow, PAPER.green, PAPER.blue],
    false,
  ),
);
await writePreview(
  IMAGE_DIR + 'project-plan-blank.svg',
  phasePreview(
    {
      title: 'Timeline · [Tên dự án]',
      phases: ['[Giai đoạn 1]', '[Giai đoạn 2]', '[Giai đoạn 3]'],
      tiles: [2, 2, 1],
      footer: 'Điền [ ] rồi xóa note Cách điền mẫu',
    },
    [PAPER.yellow],
    true,
  ),
);
console.log(
  `Wrote project-plan (${plan.cards.length} cards), project-plan-blank (${blankProject.cards.length} cards)`,
);
