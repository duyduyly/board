// Generates the system-architecture example (nested groups, group links, typed relations; Note Board
// only) and its blank template, plus their gallery previews.
import {
  PAPER,
  alert,
  group,
  guideNote,
  h,
  mermaid,
  note,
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
const COL = 270;
// Nested frames pad 28px at the sides and 60px on top, so these gaps keep sibling frames apart.
const FRONT_X = 0;
const BACK_X = 630;
const CORE_X = BACK_X;
const CORE_Y = 340;
const DATA_Y = 760;
// Outside notes stack in one tight column left of the frames (24px clear of the system frame) so Fit at 1000x800 stays large.
const SIDE_X = -340;
const GUIDE_Y = 0;
const CUSTOMER_Y = 270;
const OPS_Y = 540;
const OVERVIEW_Y = 810;

// Relation kinds: the type names the meaning, the line style makes it readable at a glance.
const KIND = {
  calls: { type: 'calls', line: 'solid', color: '#3f6b8f', label: 'gọi API' },
  event: { type: 'event', line: 'dashed', color: '#b08a4a', label: 'phát sự kiện' },
  dependency: { type: 'dependency', line: 'dotted', color: '#719a88', label: 'đọc/ghi' },
};
const link = (kind, id, source, target, description) =>
  relation(source, target, {
    id,
    label: KIND[kind].label,
    description,
    type: KIND[kind].type,
    line: KIND[kind].line,
    color: KIND[kind].color,
  });

// --- system-architecture -----------------------------------------------------------------
const cards = [
  note({
    id: 'sa-web',
    title: 'Website bán hàng',
    summary: 'Khách xem sản phẩm, thêm giỏ và đặt hàng.',
    tags: ['giao-diện'],
    x: FRONT_X,
    y: 0,
    color: PAPER.blue,
    body: [h(2, 'Việc chính'), ul(['Xem danh mục', 'Giỏ hàng', 'Thanh toán'])],
  }),
  note({
    id: 'sa-admin',
    title: 'Trang quản trị',
    summary: 'Nhân viên cập nhật sản phẩm và xử lý đơn.',
    tags: ['giao-diện'],
    x: FRONT_X + COL,
    y: 0,
    color: PAPER.blue,
    body: [h(2, 'Việc chính'), ul(['Sửa sản phẩm', 'Duyệt đơn hàng'])],
  }),
  note({
    id: 'sa-gateway',
    title: 'Cổng API',
    summary: 'Cửa vào duy nhất của mọi yêu cầu từ giao diện.',
    tags: ['dịch-vụ'],
    x: BACK_X,
    y: 0,
    body: [h(2, 'Nhiệm vụ'), ul(['Kiểm tra đăng nhập', 'Chuyển yêu cầu tới dịch vụ lõi'])],
  }),
  note({
    id: 'sa-orders',
    title: 'Dịch vụ đơn hàng',
    summary: 'Tạo đơn, tính tiền và theo dõi trạng thái đơn.',
    tags: ['lõi'],
    x: CORE_X,
    y: CORE_Y,
    body: [h(2, 'Quy tắc'), ul(['Một đơn có nhiều dòng hàng', 'Chỉ thanh toán khi còn hàng'])],
  }),
  note({
    id: 'sa-catalog',
    title: 'Dịch vụ danh mục',
    summary: 'Quản lý sản phẩm, giá và tồn kho.',
    tags: ['lõi'],
    x: CORE_X + COL,
    y: CORE_Y,
    body: [h(2, 'Quy tắc'), ul(['Giá lưu theo đồng', 'Tồn kho không âm'])],
  }),
  note({
    id: 'sa-db',
    title: 'Cơ sở dữ liệu',
    summary: 'Lưu sản phẩm, đơn hàng và khách hàng.',
    tags: ['dữ-liệu'],
    x: FRONT_X,
    y: DATA_Y,
    color: PAPER.green,
    body: [h(2, 'Bảng chính'), ul(['Sản phẩm', 'Đơn hàng', 'Khách hàng'])],
  }),
  note({
    id: 'sa-queue',
    title: 'Hàng đợi sự kiện',
    summary: 'Chuyển sự kiện đơn hàng sang các dịch vụ khác.',
    tags: ['dữ-liệu'],
    x: FRONT_X + COL,
    y: DATA_Y,
    color: PAPER.green,
    comments: ['Cần giới hạn số lần gửi lại để một sự kiện lỗi không chặn cả hàng đợi.'],
    body: [h(2, 'Sự kiện'), ul(['Đơn đã tạo', 'Đơn đã thanh toán'])],
  }),
  note({
    id: 'sa-payment',
    title: 'Cổng thanh toán',
    summary: 'Dịch vụ bên ngoài xử lý thẻ và ví điện tử.',
    tags: ['bên-ngoài'],
    x: BACK_X + COL,
    y: DATA_Y,
    status: 'in-progress',
    color: PAPER.rose,
    body: [h(2, 'Đang làm'), alert('warning', 'Mới nối được môi trường thử, chưa có khóa thật.')],
  }),
  note({
    id: 'sa-email',
    title: 'Dịch vụ email',
    summary: 'Gửi email xác nhận đơn cho khách.',
    tags: ['bên-ngoài'],
    x: BACK_X,
    y: DATA_Y,
    color: PAPER.rose,
    body: [h(2, 'Email gửi đi'), ul(['Xác nhận đơn', 'Báo giao hàng'])],
  }),
  note({
    id: 'sa-customer',
    title: 'Khách hàng',
    summary: 'Người mua; mũi tên chỉ vào cả nhóm “Giao diện”.',
    tags: ['người-dùng'],
    x: SIDE_X,
    y: CUSTOMER_Y,
    color: PAPER.green,
    body: [h(2, 'Họ cần'), ul(['Tìm hàng nhanh', 'Thanh toán an toàn'])],
  }),
  note({
    id: 'sa-ops',
    title: 'Đội vận hành',
    summary: 'Người giữ hệ thống chạy; mũi tên chỉ vào cả nhóm “Hệ thống cửa hàng”.',
    tags: ['người-dùng'],
    x: SIDE_X,
    y: OPS_Y,
    color: PAPER.green,
    body: [h(2, 'Họ cần'), ul(['Theo dõi lỗi', 'Triển khai bản mới'])],
  }),
  note({
    id: 'sa-overview',
    title: 'Tổng quan và quyết định',
    summary: 'Sơ đồ luồng chính và các quyết định kiến trúc đã chốt.',
    tags: ['tài-liệu'],
    x: SIDE_X,
    y: OVERVIEW_Y,
    body: [
      h(2, 'Luồng đặt hàng'),
      mermaid(
        [
          'flowchart LR',
          '  Web[Website] --> Gateway[Cổng API]',
          '  Gateway --> Orders[Dịch vụ đơn hàng]',
          '  Orders --> DB[(Cơ sở dữ liệu)]',
          '  Orders -.-> Queue[Hàng đợi sự kiện]',
          '  Queue -.-> Email[Dịch vụ email]',
        ].join('\n'),
      ),
      h(2, 'Quyết định kiến trúc'),
      table(
        ['Quyết định', 'Lý do'],
        [
          ['Một cổng API cho mọi giao diện', 'Đăng nhập kiểm ở một chỗ'],
          ['Gửi email qua hàng đợi', 'Đơn không chậm khi email lỗi'],
          ['Thanh toán qua dịch vụ ngoài', 'Không tự giữ dữ liệu thẻ'],
        ],
      ),
    ],
  }),
  guideNote({
    id: 'sa-guide',
    summary: 'Bốn bước thử nhóm lồng và mũi tên nhóm.',
    x: SIDE_X,
    y: GUIDE_Y,
    steps: [
      'Bấm “Sửa nhóm” trên khung “Dịch vụ” để xem tên, mô tả và nhóm cha “Hệ thống cửa hàng”.',
      'Mũi tên từ note “Khách hàng” chỉ vào cả khung “Giao diện”; trong “Sửa nhóm” bỏ mũi tên để thử.',
      'Kéo tên khung “Lõi nghiệp vụ” để di chuyển cả nhóm cùng hai note bên trong.',
      'Chọn hai note chưa có nhóm rồi bấm “Tạo nhóm”; “Rã nhóm” giữ nguyên các note.',
    ],
  }),
];

const relations = [
  link(
    'calls',
    'sa-r-web-gateway',
    'sa-web',
    'sa-gateway',
    'Website gửi mọi yêu cầu qua cổng API.',
  ),
  link(
    'calls',
    'sa-r-admin-gateway',
    'sa-admin',
    'sa-gateway',
    'Trang quản trị cũng đi qua cổng API.',
  ),
  link(
    'calls',
    'sa-r-gateway-orders',
    'sa-gateway',
    'sa-orders',
    'Cổng chuyển yêu cầu đặt hàng sang dịch vụ đơn hàng.',
  ),
  link(
    'calls',
    'sa-r-gateway-catalog',
    'sa-gateway',
    'sa-catalog',
    'Cổng chuyển yêu cầu xem sản phẩm sang dịch vụ danh mục.',
  ),
  link(
    'calls',
    'sa-r-orders-payment',
    'sa-orders',
    'sa-payment',
    'Đơn hàng nhờ dịch vụ ngoài thu tiền.',
  ),
  link(
    'event',
    'sa-r-orders-queue',
    'sa-orders',
    'sa-queue',
    'Đơn hàng phát sự kiện mỗi khi đơn đổi trạng thái.',
  ),
  link(
    'event',
    'sa-r-queue-email',
    'sa-queue',
    'sa-email',
    'Hàng đợi giao sự kiện để gửi email xác nhận.',
  ),
  link('dependency', 'sa-r-orders-db', 'sa-orders', 'sa-db', 'Đơn hàng đọc và ghi bảng đơn.'),
  link(
    'dependency',
    'sa-r-catalog-db',
    'sa-catalog',
    'sa-db',
    'Danh mục đọc và ghi bảng sản phẩm.',
  ),
];

const groups = [
  group({
    id: 'sa-g-system',
    title: 'Hệ thống cửa hàng',
    description: 'Phần do đội mình xây và vận hành: giao diện và dịch vụ.',
    links: [{ id: 'sa-g-system-link', source: 'sa-ops' }],
  }),
  group({
    id: 'sa-g-frontend',
    title: 'Giao diện',
    description: 'Nơi khách và nhân viên thao tác.',
    parentId: 'sa-g-system',
    cardIds: ['sa-web', 'sa-admin'],
    links: [{ id: 'sa-g-frontend-link', source: 'sa-customer' }],
  }),
  group({
    id: 'sa-g-backend',
    title: 'Dịch vụ',
    description: 'Cổng API và các dịch vụ xử lý nghiệp vụ.',
    parentId: 'sa-g-system',
    cardIds: ['sa-gateway'],
  }),
  group({
    id: 'sa-g-core',
    title: 'Lõi nghiệp vụ',
    description: 'Hai dịch vụ giữ quy tắc bán hàng.',
    parentId: 'sa-g-backend',
    cardIds: ['sa-orders', 'sa-catalog'],
  }),
  group({
    id: 'sa-g-data',
    title: 'Dữ liệu',
    description: 'Nơi lưu và chuyển dữ liệu giữa các dịch vụ.',
    cardIds: ['sa-db', 'sa-queue'],
  }),
  group({
    id: 'sa-g-external',
    title: 'Dịch vụ ngoài',
    description: 'Dịch vụ của bên khác mà hệ thống gọi tới.',
    cardIds: ['sa-payment', 'sa-email'],
  }),
];

const system = project({
  title: 'Kiến trúc cửa hàng trực tuyến',
  description: 'Sơ đồ mẫu: nhóm lồng nhau, mũi tên nhóm và ba loại quan hệ giữa các thành phần.',
  cards,
  relations,
  groups,
});

// --- system-architecture-blank -----------------------------------------------------------
const BLANK_SUMMARY = '[Vai trò của thành phần này]';
const blank = (id, title, x, y, extra = {}) =>
  note({
    id,
    title,
    summary: BLANK_SUMMARY,
    x,
    y,
    body: [h(2, '[Chi tiết]'), p('[Mô tả thành phần]')],
    ...extra,
  });
const blankGroup = (id, title, cardIds, extra = {}) =>
  group({ id, title, description: '[Vai trò của nhóm này]', cardIds, ...extra });

const blankCards = [
  blank('sab-ui', '[Thành phần giao diện]', 0, 0, { color: PAPER.blue }),
  blank('sab-svc-1', '[Dịch vụ 1]', 360, 0),
  blank('sab-svc-2', '[Dịch vụ 2]', 660, 0),
  blank('sab-store', '[Kho dữ liệu]', 0, 400, { color: PAPER.green }),
  blank('sab-ext', '[Dịch vụ bên ngoài]', 360, 400, { color: PAPER.rose }),
  blank('sab-user', '[Người dùng]', -380, 0, { color: PAPER.green }),
  guideNote({
    id: 'sab-guide',
    title: 'Cách điền mẫu',
    summary: 'Bốn bước để biến mẫu thành sơ đồ của bạn.',
    x: -380,
    y: 400,
    steps: [
      'Mở từng note và thay các chữ trong “[ ]” bằng tên thành phần thật.',
      'Bấm “Sửa nhóm” trên khung để đổi tên và mô tả nhóm.',
      'Chọn hai note chưa có nhóm rồi bấm “Tạo nhóm” để thêm một nhóm mới.',
      'Tìm “[” trong ô “Tìm note” để thấy chỗ chưa điền, rồi xóa note hướng dẫn này khi xong.',
    ],
  }),
];
const blankProject = project({
  title: '[Tên hệ thống]',
  description: '[Hệ thống làm gì cho ai, trong một câu]',
  cards: blankCards,
  relations: [
    link('calls', 'sab-r-ui-svc', 'sab-ui', 'sab-svc-1', '[Giao diện gọi dịch vụ nào]'),
    link(
      'dependency',
      'sab-r-svc-store',
      'sab-svc-1',
      'sab-store',
      '[Dịch vụ đọc và ghi dữ liệu nào]',
    ),
  ],
  groups: [
    blankGroup('sab-g-system', '[Hệ thống]', []),
    blankGroup('sab-g-ui', '[Giao diện]', ['sab-ui'], {
      parentId: 'sab-g-system',
      links: [{ id: 'sab-g-ui-link', source: 'sab-user' }],
    }),
    blankGroup('sab-g-svc', '[Dịch vụ]', ['sab-svc-1', 'sab-svc-2'], { parentId: 'sab-g-system' }),
    blankGroup('sab-g-data', '[Dữ liệu]', ['sab-store']),
    blankGroup('sab-g-ext', '[Dịch vụ ngoài]', ['sab-ext']),
  ],
});

// --- previews ----------------------------------------------------------------------------
// The kit draws 11px labels; previews are shown at about 400px wide, so text is bumped to 13px.
const readable = (fragment) => fragment.replaceAll('font-size="11"', 'font-size="13"');
const architecturePreview = ({ title, names, papers, placeholder, core }) => {
  const tile = (x, y, w, i) =>
    readable(svg.tile(x, y, w, papers[i % papers.length], { placeholder }));
  const frame = (x, y, w, h, label) => readable(svg.frame(x, y, w, h, label));
  // The real example nests a Core group in Services; the blank has two plain service notes.
  const upper = core ? 126 : 68;
  const lowerY = core ? 206 : 150;
  return [
    readable(svg.label(12, 20, title)),
    frame(88, 30, 304, upper + 34, names.system),
    frame(96, 54, 84, upper, names.frontend),
    tile(104, 76, 68, 0),
    ...(core ? [tile(104, 112, 68, 1)] : []),
    frame(188, 54, 196, upper, names.backend),
    ...(core
      ? [
          tile(198, 76, 176, 2),
          frame(198, 110, 176, 62, names.core),
          tile(208, 134, 76, 0),
          tile(290, 134, 76, 1),
        ]
      : [tile(198, 76, 84, 2), tile(290, 76, 84, 2)]),
    frame(88, lowerY, 140, 80, names.data),
    tile(98, lowerY + 26, core ? 58 : 120, 1),
    ...(core ? [tile(162, lowerY + 26, 58, 2)] : []),
    frame(240, lowerY, 152, 80, names.external),
    tile(250, lowerY + 26, core ? 62 : 132, 3),
    ...(core ? [tile(320, lowerY + 26, 62, 3)] : []),
    // Outside notes: the user(s) point at a group, the guide and overview stay unframed.
    tile(8, 72, 56, 1),
    svg.arrow(66, 85, 94, 85),
    ...(core ? [tile(8, 130, 56, 1), svg.arrow(66, 143, 86, 143), tile(8, 206, 56, 0)] : []),
    tile(8, lowerY + 26, 56, 0),
    svg.arrow(172, 89, 200, 89),
    ...(core
      ? [
          svg.arrow(286, 102, 286, 136),
          svg.arrow(246, 162, 170, 232, { dashed: true }),
          svg.arrow(330, 162, 322, 232, { dashed: true }),
        ]
      : [svg.arrow(240, 102, 160, lowerY + 26, { dashed: true })]),
  ];
};

await writeProject(DATA_DIR + 'system-architecture.json', system);
await writeProject(DATA_DIR + 'system-architecture-blank.json', blankProject);
await writePreview(
  IMAGE_DIR + 'system-architecture.svg',
  architecturePreview({
    title: 'Kiến trúc cửa hàng trực tuyến',
    names: {
      system: 'Hệ thống cửa hàng',
      frontend: 'Giao diện',
      backend: 'Dịch vụ',
      core: 'Lõi',
      data: 'Dữ liệu',
      external: 'Dịch vụ ngoài',
    },
    papers: [PAPER.yellow, PAPER.green, PAPER.blue, PAPER.rose],
    placeholder: false,
    core: true,
  }),
);
await writePreview(
  IMAGE_DIR + 'system-architecture-blank.svg',
  architecturePreview({
    title: '[Tên hệ thống]',
    names: {
      system: '[Hệ thống]',
      frontend: '[Giao diện]',
      backend: '[Dịch vụ]',
      data: '[Dữ liệu]',
      external: '[Dịch vụ ngoài]',
    },
    papers: [PAPER.yellow],
    placeholder: true,
    core: false,
  }),
);
console.log(
  `Wrote system-architecture (${system.cards.length} cards), system-architecture-blank (${blankProject.cards.length} cards)`,
);
