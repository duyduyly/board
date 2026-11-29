// Generates the "Nested groups" gallery example (Note Board only) and its preview SVG.
// Usage: node scripts/generate-group-atlas.mjs
import fs from 'node:fs/promises';
import { stage } from '../assets/js/json/validator.js';
import { documentText } from '../assets/js/graph/html-document.js';

const DATA_FILE = new URL('../assets/data/group-atlas-example.json', import.meta.url);
const PREVIEW_FILE = new URL('../assets/images/templates/group-atlas.svg', import.meta.url);
const CARD_SIZE = 260;
const PAPER = ['#FFF2B0', '#E3EFE8', '#E8F0FB'];
const COMMENT_TIME = '2026-06-01T09:00:00.000Z';

const h = (tag, ...children) => ({ tag, attributes: {}, children });
const li = (text) => h('li', text);

/** One note: title, summary and a short document with a heading plus bullet points. */
function note(id, title, summary, heading, bullets, x, y, paper, extra = {}) {
  const doc = {
    version: 1,
    format: 'html-bs5',
    components: [h('h1', title), h('p', summary), h('h2', heading), h('ul', ...bullets.map(li))],
  };
  return {
    id,
    title,
    summary,
    type: 'note',
    tags: ['nhóm'],
    position: { x, y },
    size: { width: CARD_SIZE, height: CARD_SIZE },
    style: { backgroundColor: paper, textColor: '#23332D', borderColor: '#B8B488' },
    content: documentText(doc),
    extensions: {
      'card-atlas:typography': { title: { fontSize: 20 }, summary: { fontSize: 14 } },
      'card-atlas:document': doc,
      ...extra,
    },
  };
}

const status = (value) => ({ 'card-atlas:status': { value } });
const comment = (id, text) => ({
  'card-atlas:comments': { version: 1, items: [{ id: id + '-c0', createdAt: COMMENT_TIME, text }] },
});

// Button names below are the exact labels from the vi dictionary.
const GUIDE_STEPS = [
  'Chọn từ hai note chưa có nhóm rồi bấm Tạo nhóm.',
  'Thêm vào nhóm… đưa các note đang chọn vào một nhóm có sẵn; Bỏ khỏi nhóm đưa chúng ra. Trên từng note cũng có nút nhóm ở dải trạng thái: + để thêm vào nhóm, − để bỏ khỏi nhóm.',
  'Kéo chấm nối của note rồi thả lên khung nhóm để vẽ mũi tên chỉ vào nhóm.',
  'Sửa nhóm để đổi tên, thêm Mô tả ngắn hoặc bỏ mũi tên.',
  'Rã nhóm giữ nguyên các note; nhóm lồng tối đa 3 cấp.',
  'Khi bật Timeline, mỗi nhóm ngoài cùng trên board dự án là một nhóm trên Timeline.',
];

const cards = [
  note(
    'ga-goal',
    'Mục tiêu sản phẩm',
    'Mũi tên của note này chỉ vào cả nhóm “Sản phẩm”.',
    'Cần đạt',
    ['Ra mắt bản đầu tiên trong quý', 'Giữ trải nghiệm đơn giản'],
    650,
    920,
    PAPER[0],
  ),
  note(
    'ga-feedback',
    'Phản hồi người dùng',
    'Mũi tên chỉ thẳng vào nhóm “Giao diện”, không vào từng note.',
    'Điều đã nghe',
    ['Chữ hơi nhỏ trên màn hình hẹp', 'Cần trạng thái rỗng rõ hơn'],
    150,
    920,
    PAPER[1],
  ),
  note(
    'ga-guide',
    'Thử nhanh',
    'Thử các thao tác nhóm ngay trên board này.',
    'Gợi ý',
    GUIDE_STEPS,
    1380,
    0,
    PAPER[2],
  ),
  note(
    'ga-d-research',
    'Nghiên cứu',
    'Tìm hiểu người dùng và nhu cầu thật.',
    'Việc cần làm',
    ['Phỏng vấn 5 người', 'Tóm tắt vấn đề chính'],
    0,
    0,
    PAPER[1],
    status('done'),
  ),
  note(
    'ga-d-wireframe',
    'Khung sườn',
    'Phác thảo luồng màn hình chính.',
    'Việc cần làm',
    ['Vẽ 3 màn hình', 'Chốt luồng chính'],
    300,
    0,
    PAPER[2],
  ),
  note(
    'ga-u-palette',
    'Bảng màu',
    'Chọn màu và chữ cho giao diện.',
    'Việc cần làm',
    ['Hai chế độ sáng và tối', 'Kiểm tra độ tương phản'],
    0,
    400,
    PAPER[0],
    comment('ga-u-palette', 'Nên thử thêm một màu nhấn dịu hơn.'),
  ),
  note(
    'ga-u-states',
    'Trạng thái',
    'Mô tả các trạng thái rỗng, lỗi và đang tải.',
    'Việc cần làm',
    ['Viết nội dung cho từng trạng thái', 'Thêm gợi ý bước tiếp theo'],
    300,
    400,
    PAPER[1],
  ),
  note(
    'ga-b-api',
    'Giao diện lập trình',
    'Dựng các điểm cuối cho dữ liệu chính.',
    'Việc cần làm',
    ['Định nghĩa cấu trúc dữ liệu', 'Trả lỗi dễ hiểu'],
    680,
    0,
    PAPER[2],
    status('in-progress'),
  ),
  note(
    'ga-b-tests',
    'Kiểm thử',
    'Bảo vệ các hành vi quan trọng.',
    'Việc cần làm',
    ['Test luồng chính', 'Chạy tự động mỗi lần đẩy mã'],
    980,
    0,
    PAPER[0],
    comment('ga-b-tests', 'Thêm test cho trường hợp dữ liệu rỗng.'),
  ),
  note(
    'ga-o-deploy',
    'Phát hành',
    'Đưa bản mới đến người dùng.',
    'Việc cần làm',
    ['Chuẩn bị ghi chú phát hành', 'Có sẵn đường lui'],
    1100,
    920,
    PAPER[1],
    status('blocked'),
  ),
  note(
    'ga-o-monitor',
    'Theo dõi',
    'Quan sát sau khi phát hành.',
    'Việc cần làm',
    ['Đặt cảnh báo lỗi', 'Xem lại sau một tuần'],
    1400,
    920,
    PAPER[2],
  ),
];

const relations = [
  ['ga-d-research', 'ga-d-wireframe'],
  ['ga-d-wireframe', 'ga-u-palette'],
  ['ga-u-palette', 'ga-u-states'],
  ['ga-b-api', 'ga-b-tests'],
  ['ga-d-wireframe', 'ga-b-api'],
  ['ga-b-tests', 'ga-o-deploy'],
  ['ga-o-deploy', 'ga-o-monitor'],
].map(([source, target], n) => ({
  id: `ga-r${n}`,
  source,
  target,
  label: '',
  description: '',
  type: 'default',
  style: { color: '#64748b', line: 'solid', arrow: 'end' },
}));

const groups = [
  {
    id: 'ga-g-product',
    title: 'Sản phẩm',
    description: 'Nhóm ngoài cùng: không có note trực tiếp, chỉ chứa hai nhóm con.',
    cardIds: [],
    links: [{ id: 'ga-l-goal', source: 'ga-goal' }],
  },
  {
    id: 'ga-g-design',
    title: 'Thiết kế',
    description: 'Nhóm cấp 2 chứa nhóm con “Giao diện”.',
    parentId: 'ga-g-product',
    cardIds: ['ga-d-research', 'ga-d-wireframe'],
  },
  {
    id: 'ga-g-ui',
    title: 'Giao diện',
    description: 'Cấp 3: mức lồng sâu nhất.',
    parentId: 'ga-g-design',
    cardIds: ['ga-u-palette', 'ga-u-states'],
    links: [{ id: 'ga-l-feedback', source: 'ga-feedback' }],
  },
  {
    id: 'ga-g-build',
    title: 'Xây dựng',
    parentId: 'ga-g-product',
    cardIds: ['ga-b-api', 'ga-b-tests'],
  },
  {
    id: 'ga-g-ops',
    title: 'Vận hành',
    description: 'Nhóm ngoài cùng thứ hai, không lồng.',
    cardIds: ['ga-o-deploy', 'ga-o-monitor'],
  },
];

const project = {
  version: '1.0',
  metadata: {
    title: 'Nhóm lồng nhau',
    description: 'Ví dụ nhóm 3 cấp có mô tả và mũi tên chỉ vào nhóm: kéo, sửa hoặc rã nhóm để thử.',
  },
  canvas: { zoom: 0.5, position: { x: 150, y: 110 } },
  cards,
  relations,
  extensions: { 'card-atlas:groups': { groups } },
};

const staged = stage(JSON.stringify(project));
if (staged.errors.length) throw new Error(JSON.stringify(staged.errors, null, 2));

/** Simplified 400x300 (4:3) preview like timeline-atlas.svg: nested dashed frames, bar tiles, two arrows. */
function previewSvg() {
  const title = new Map(groups.map((g) => [g.id, g.title]));
  const frame = (id, x, y, w, hgt) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="6" fill="none" stroke="#719a88" stroke-width="2" stroke-dasharray="5 3"/>` +
    `<text x="${x + 8}" y="${y + 14}" fill="#52675d" font-family="sans-serif" font-size="11" font-weight="600">${title.get(id)}</text>`;
  const tile = (x, y, w, paper) =>
    `<rect x="${x}" y="${y}" width="${w}" height="26" rx="2" fill="${paper}" stroke="#809f90" stroke-width="2"/>` +
    `<rect x="${x + 6}" y="${y + 7}" width="${w - 16}" height="4" rx="2" fill="#23332d"/>` +
    `<rect x="${x + 6}" y="${y + 15}" width="${w - 12}" height="3" rx="1.5" fill="#52675d"/>`;
  const label = (x, y, w, text, paper) =>
    `<rect x="${x}" y="${y}" width="${w}" height="30" rx="2" fill="${paper}" stroke="#809f90" stroke-width="2"/>` +
    `<text x="${x + w / 2}" y="${y + 19}" text-anchor="middle" fill="#23332d" font-family="sans-serif" font-size="11" font-weight="600">${text}</text>`;
  const arrow = (x, y0, y1) =>
    `<path d="M${x},${y0} L${x},${y1}" fill="none" stroke="#b08a4a" stroke-width="2" stroke-dasharray="5 3" marker-end="url(#head)"/>`;
  return (
    [
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">',
      '<defs><marker id="head" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#b08a4a"/></marker></defs>',
      '<rect width="400" height="300" fill="#f8f5ec"/>',
      frame('ga-g-product', 16, 20, 262, 178),
      frame('ga-g-design', 26, 44, 122, 146),
      frame('ga-g-ui', 34, 100, 106, 82),
      frame('ga-g-build', 158, 44, 112, 60),
      frame('ga-g-ops', 292, 44, 92, 60),
      '<path d="M82,81 L92,81 M116,94 L63,126 M84,139 L90,139 M140,81 L166,81 M210,81 L218,81 M262,81 L300,81 M334,81 L342,81" fill="none" stroke="#719a88" stroke-width="2"/>',
      tile(34, 68, 48, PAPER[1]),
      tile(92, 68, 48, PAPER[2]),
      tile(42, 126, 42, PAPER[0]),
      tile(90, 126, 42, PAPER[1]),
      tile(166, 68, 44, PAPER[2]),
      tile(218, 68, 44, PAPER[0]),
      tile(300, 68, 34, PAPER[1]),
      tile(342, 68, 34, PAPER[2]),
      label(40, 232, 100, 'Phản hồi', PAPER[1]),
      label(170, 232, 70, 'Mục tiêu', PAPER[0]),
      arrow(90, 232, 184),
      arrow(205, 232, 200),
      '</svg>',
    ].join('\n') + '\n'
  );
}

await fs.writeFile(DATA_FILE, JSON.stringify(project, null, 2) + '\n');
await fs.writeFile(PREVIEW_FILE, previewSvg());
console.log('Wrote group-atlas example and preview.');
