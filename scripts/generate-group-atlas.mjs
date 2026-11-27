// Generates the "Nested groups" gallery example (Note Board only) and its preview SVG.
// Usage: node scripts/generate-group-atlas.mjs
import fs from 'node:fs/promises';
import { stage } from '../assets/js/json/validator.js';
import { documentText } from '../assets/js/graph/html-document.js';

const DATA_FILE = new URL('../assets/data/group-atlas-example.json', import.meta.url);
const PREVIEW_FILE = new URL('../assets/images/templates/group-atlas.svg', import.meta.url);
const CARD_SIZE = 260;
const FRAME_PAD = 40;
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
];

const cards = [
  note(
    'ga-goal',
    'Mục tiêu sản phẩm',
    'Mũi tên của note này chỉ vào cả nhóm “Sản phẩm”.',
    'Cần đạt',
    ['Ra mắt bản đầu tiên trong quý', 'Giữ trải nghiệm đơn giản'],
    0,
    -560,
    PAPER[0],
  ),
  note(
    'ga-feedback',
    'Phản hồi người dùng',
    'Mũi tên chỉ thẳng vào nhóm “Giao diện”, không vào từng note.',
    'Điều đã nghe',
    ['Chữ hơi nhỏ trên màn hình hẹp', 'Cần trạng thái rỗng rõ hơn'],
    1400,
    -560,
    PAPER[1],
  ),
  note(
    'ga-guide',
    'Thử nhanh',
    'Thử các thao tác nhóm ngay trên board này.',
    'Gợi ý',
    GUIDE_STEPS,
    2000,
    520,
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
    320,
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
    420,
    PAPER[0],
    comment('ga-u-palette', 'Nên thử thêm một màu nhấn dịu hơn.'),
  ),
  note(
    'ga-u-states',
    'Trạng thái',
    'Mô tả các trạng thái rỗng, lỗi và đang tải.',
    'Việc cần làm',
    ['Viết nội dung cho từng trạng thái', 'Thêm gợi ý bước tiếp theo'],
    320,
    420,
    PAPER[1],
  ),
  note(
    'ga-b-api',
    'Giao diện lập trình',
    'Dựng các điểm cuối cho dữ liệu chính.',
    'Việc cần làm',
    ['Định nghĩa cấu trúc dữ liệu', 'Trả lỗi dễ hiểu'],
    900,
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
    1220,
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
    2000,
    0,
    PAPER[1],
    status('blocked'),
  ),
  note(
    'ga-o-monitor',
    'Theo dõi',
    'Quan sát sau khi phát hành.',
    'Việc cần làm',
    ['Đặt cảnh báo lỗi', 'Xem lại sau một tuần'],
    2320,
    0,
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
  canvas: { zoom: 0.35, position: { x: 80, y: 240 } },
  cards,
  relations,
  extensions: { 'card-atlas:groups': { groups } },
};

const staged = stage(JSON.stringify(project));
if (staged.errors.length) throw new Error(JSON.stringify(staged.errors, null, 2));

/** Frame-style preview: each group is a dashed frame around its notes, notes are plain tiles. */
function previewSvg() {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const center = (id) => {
    const { x, y } = byId.get(id).position;
    return `${x + CARD_SIZE / 2},${y + CARD_SIZE / 2}`;
  };
  const frames = [
    [
      'ga-g-product',
      ['ga-d-research', 'ga-d-wireframe', 'ga-u-palette', 'ga-u-states', 'ga-b-api', 'ga-b-tests'],
      3,
    ],
    ['ga-g-design', ['ga-d-research', 'ga-d-wireframe', 'ga-u-palette', 'ga-u-states'], 2],
    ['ga-g-ui', ['ga-u-palette', 'ga-u-states'], 1],
    ['ga-g-build', ['ga-b-api', 'ga-b-tests'], 1],
    ['ga-g-ops', ['ga-o-deploy', 'ga-o-monitor'], 1],
  ];
  const title = new Map(groups.map((g) => [g.id, g.title]));
  const out = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="-240 -700 3000 1760">',
    '<rect x="-240" y="-700" width="3000" height="1760" fill="#f8f5ec"/>',
  ];
  for (const [id, ids, level] of frames) {
    const positions = ids.map((cardId) => byId.get(cardId).position);
    const pad = FRAME_PAD * level;
    const x0 = Math.min(...positions.map((p) => p.x)) - pad;
    const y0 = Math.min(...positions.map((p) => p.y)) - pad - 40;
    const x1 = Math.max(...positions.map((p) => p.x)) + CARD_SIZE + pad;
    const y1 = Math.max(...positions.map((p) => p.y)) + CARD_SIZE + pad;
    out.push(
      `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="14" fill="none" stroke="#719a88" stroke-width="6" stroke-dasharray="24 12"/>`,
      `<text x="${x0 + 20}" y="${y0 + 36}" fill="#52675d" font-family="sans-serif" font-size="36" font-weight="600">${title.get(id)}</text>`,
    );
  }
  for (const r of relations)
    out.push(
      `<path d="M${center(r.source)} L${center(r.target)}" fill="none" stroke="#719a88" stroke-width="5"/>`,
    );
  for (const link of groups.flatMap((g) => g.links || [])) {
    const { x, y } = byId.get(link.source).position;
    out.push(
      `<path d="M${x + CARD_SIZE / 2},${y + CARD_SIZE} L${x + CARD_SIZE / 2},${y + CARD_SIZE + 160}" fill="none" stroke="#b08a4a" stroke-width="5" stroke-dasharray="14 10"/>`,
    );
  }
  for (const c of cards) {
    const { x, y } = c.position;
    out.push(
      `<rect x="${x}" y="${y}" width="${CARD_SIZE}" height="${CARD_SIZE}" rx="2" fill="${c.style.backgroundColor}" stroke="#809f90" stroke-width="3"/>`,
      `<text x="${x + 14}" y="${y + 38}" fill="#23332d" font-family="sans-serif" font-size="20" font-weight="600">${c.title}</text>`,
    );
  }
  out.push('</svg>');
  return out.join('\n') + '\n';
}

await fs.writeFile(DATA_FILE, JSON.stringify(project, null, 2) + '\n');
await fs.writeFile(PREVIEW_FILE, previewSvg());
console.log('Wrote group-atlas example and preview.');
