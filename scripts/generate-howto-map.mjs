// Generates assets/data/templates/howto.json (+ preview SVG): a Mind Map "Cách dùng Card Atlas" whose
// eight feature branches each carry the best-practice rules (BP-01..BP-11) as a Detail document.
import { convertMind } from '../assets/js/graph/convert-mind.js';
import {
  PAPER,
  alert,
  guideNote,
  h,
  note,
  ol,
  p,
  project,
  relation,
  svg,
  ul,
  writePreview,
  writeProject,
} from './example-kit.mjs';

const OUT = 'assets/data/templates/howto.json';
const PREVIEW = 'assets/images/templates/howto.svg';
const ROOT = 'ht-root';
const COLUMN_STEP = 290;
const ROW_STEP = 290;
const COLUMNS = 4;

const features = [
  {
    key: 'note-board',
    title: 'Note Board',
    summary: 'Ghi nhanh, mỗi note một ý.',
    color: PAPER.yellow,
    tags: ['note-board'],
    when: 'Khi cần ghi nhanh hoặc sắp xếp ý tưởng theo không gian. Một dự án chỉ có một đồ thị; mỗi view giữ vị trí riêng.',
    good: [
      'Mỗi note một ý; tiêu đề khoảng sáu từ, phần tóm tắt một câu.',
      'Để chi tiết trong tài liệu của note, không nhét vào tiêu đề.',
      'Dùng ít tag, viết thường và nối bằng gạch ngang, ví dụ ý-tưởng.',
    ],
    avoid: ['Một note chứa nhiều ý khác nhau.', 'Tag dài hoặc trùng nghĩa nhau.'],
    tryIt: [
      'Thêm một note từ "Thư viện note" ở bên trái, đặt tiêu đề ngắn và một câu tóm tắt.',
      'Nối hai note bằng mũi tên bằng cách kéo chấm nối.',
    ],
    sample: 'Ghi chép & nhật ký · Note Board',
  },
  {
    key: 'mind-map',
    title: 'Mind Map',
    summary: 'Một chủ đề từ một gốc.',
    color: PAPER.green,
    tags: ['mind-map'],
    when: 'Khi muốn khai triển một chủ đề từ một note gốc ra các nhánh. Mind Map được tạo bằng cách chọn note gốc rồi chuyển đổi.',
    good: [
      'Chọn note gốc là chủ đề chính, mỗi nhánh một khía cạnh.',
      'Đặt nhãn mũi tên bằng động từ ngắn khi cần giải thích quan hệ.',
      'Phân biệt nhánh (cha con) với tham chiếu (liên kết chéo giữa hai nhánh).',
    ],
    avoid: ['Nhánh quá sâu khiến khó đọc.', 'Dùng tham chiếu thay cho nhánh chính.'],
    tryIt: [
      'Bấm "Note Board", bấm nút "?" ở góc phải, trong "Công cụ dự án" chọn "Chuyển sang Mind Map" rồi chọn note gốc.',
      'Bấm "Mind Map" trên thanh công cụ để xem bố cục tỏa ra từ gốc, và "Note Board" để quay lại.',
    ],
    sample: 'Học một chủ đề · Mind Map',
  },
  {
    key: 'timeline',
    title: 'Timeline',
    summary: 'Việc có ngày và trạng thái.',
    color: PAPER.blue,
    tags: ['timeline'],
    when: 'Khi công việc có ngày bắt đầu, kết thúc hoặc mốc hoàn thành.',
    good: [
      'Tiêu đề và mô tả Timeline nêu mục tiêu và thời hạn.',
      'Dùng khoảng ngày cho việc kéo dài, điểm ngày cho mốc.',
      'Cập nhật trạng thái thường xuyên và lọc theo từng trạng thái khi rà soát.',
    ],
    avoid: ['Để note không có ngày mà vẫn mong thấy trên lịch.', 'Quên cập nhật trạng thái.'],
    tryIt: [
      'Mở mẫu "Kế hoạch dự án · Timeline theo giai đoạn" trong "Thư viện mẫu"; bản đồ này không có Timeline riêng.',
      'Trong mẫu đó, mở ô “Tất cả trạng thái” ở đầu Timeline và chọn "Bị chặn" để xem việc đang vướng.',
    ],
    sample: 'Kế hoạch dự án · Timeline theo giai đoạn',
  },
  {
    key: 'groups',
    title: 'Nhóm và mũi tên',
    summary: 'Gom note theo giai đoạn.',
    color: PAPER.rose,
    tags: ['nhóm'],
    when: 'Khi nhiều note cùng thuộc một giai đoạn hoặc một thành phần.',
    good: [
      'Đặt tên nhóm bằng danh từ và thêm mô tả một câu.',
      'Lồng nhóm tối đa ba cấp; nhóm ngoài cùng trên board dự án là nhóm Timeline, nhóm con chỉ là chú thích.',
      'Dùng mũi tên vào nhóm khi một note liên quan đến cả nhóm.',
      'Mũi tên quan hệ: nhãn là động từ, mỗi kiểu (gọi, sự kiện, phụ thuộc) dùng một kiểu nét nhất quán.',
    ],
    avoid: ['Nhóm quá sâu hoặc chồng chéo.', 'Mỗi note một nhóm riêng.'],
    tryIt: [
      'Chọn từ hai note rồi bấm "Tạo nhóm".',
      'Chọn "Sửa nhóm" để đổi tên và thêm mô tả; "Rã nhóm" vẫn giữ các note.',
    ],
    sample: 'Kiến trúc hệ thống · Thành phần và luồng gọi',
  },
  {
    key: 'node-boards',
    title: 'Board con',
    summary: 'Một note, một board riêng.',
    color: PAPER.green,
    tags: ['board-con'],
    when: 'Khi một note trên Timeline cần hơn ba note con.',
    good: [
      'Chỉ một cấp board con để dễ theo dõi.',
      'Dùng Mind Map bên trong board con cho việc cần chia nhỏ.',
      'Dùng "Xem tất cả" để rà soát mọi board con cạnh nhau.',
    ],
    avoid: ['Board con lồng nhiều cấp.', 'Chuyển sang board con khi chỉ có một hai note.'],
    tryIt: [
      'Mở mẫu "Kế hoạch dự án · Timeline theo giai đoạn" trong "Thư viện mẫu", rồi bấm "Mở board" ở dòng "Thiết kế giao diện".',
      'Quay lại Timeline rồi bấm "Xem tất cả" để so sánh các board con.',
    ],
    sample: 'Kế hoạch dự án · Timeline theo giai đoạn',
  },
  {
    key: 'documents',
    title: 'Tài liệu chi tiết',
    summary: 'Tiêu đề, danh sách, bảng, mã.',
    color: PAPER.yellow,
    tags: ['tài-liệu'],
    when: 'Khi một note cần nội dung dài hơn phần tóm tắt.',
    good: [
      'Dùng tiêu đề, danh sách ngắn, bảng, hộp cảnh báo, khối mã và sơ đồ Mermaid.',
      'Bắt đầu từ ❖ Thư viện trong Detail thay vì gõ bố cục từ đầu; note "Thành phần Detail" đi kèm mẫu "Kế hoạch dự án · Timeline theo giai đoạn" và "Học một chủ đề · Mind Map" là bản xem trước các thành phần.',
      'Một tài liệu giải quyết một câu hỏi.',
    ],
    avoid: ['Đoạn văn rất dài không có tiêu đề.', 'Chép nguyên mã nguồn lớn vào note.'],
    tryIt: [
      'Mở một note bằng nút ↗ (mở Detail), bấm nút ✎ "Soạn thảo khối" ở đầu Detail, thêm một bảng từ ❖ Thư viện, rồi bấm "Áp dụng".',
      'Viết một đoạn mã trong khối mã và thử chèn một sơ đồ Mermaid.',
    ],
    sample: 'Kiến trúc hệ thống · Thành phần và luồng gọi',
  },
  {
    key: 'status',
    title: 'Trạng thái và bình luận',
    summary: 'Ghi tiến độ và quyết định.',
    color: PAPER.blue,
    tags: ['trạng-thái'],
    when: 'Khi cần theo dõi tiến độ hoặc nhớ vì sao đã chọn một hướng.',
    good: [
      'Cập nhật trạng thái ngay khi đổi, không để dồn.',
      'Ghi quyết định thành bình luận có ngày để dễ truy lại.',
      'Ghim note tham chiếu đã hoàn tất để không sửa nhầm.',
    ],
    avoid: ['Để mọi note ở "Mới" mãi mãi.', 'Ghi quyết định rải rác trong nhiều note.'],
    tryIt: [
      'Bấm chip trạng thái trên một note (tooltip “Đổi trạng thái”) rồi chọn “Xong”; đóng Detail trước khi đổi.',
      'Thêm một bình luận mô tả lý do rồi ghim note đã xong.',
    ],
    sample: 'Kế hoạch dự án · Timeline theo giai đoạn',
  },
  {
    key: 'save',
    title: 'Lưu, chia sẻ và mẫu trống',
    summary: 'Xuất JSON đều đặn.',
    color: PAPER.rose,
    tags: ['lưu'],
    when: 'Khi kết thúc một phiên làm việc hoặc cần gửi cho người khác.',
    good: [
      'Hoàn tác khi sai, "Áp dụng" khi chắc chắn; xuất dự án thường xuyên bằng "Xuất dự án".',
      'Xuất Word hoặc Markdown để chia sẻ; chỉ JSON mới mở lại được bằng "Nhập JSON".',
      'Khôi phục tự động chỉ chạy khi bạn bật; không phụ thuộc vào nó.',
      'Mẫu trống dùng chỗ điền [...]; tìm "[" để thấy note chưa điền và xóa note hướng dẫn khi xong.',
    ],
    avoid: ['Đóng trang khi chưa xuất dự án.', 'Để lại chỗ điền [...] trong bản cuối.'],
    tryIt: [
      'Bấm "Hoàn tác" sau một thay đổi, rồi "Xuất dự án" để lưu JSON.',
      'Mở một mẫu trống trong "Thư viện mẫu" và điền các chỗ [...].',
    ],
    sample: 'Mẫu trống · Kế hoạch dự án',
  },
];

const idOf = (/** @type {string} */ key) => 'ht-' + key;

// Note Board layout: compact grid so Fit stays readable; root and guide share the first row.
// Slot 0 is the root, slot 1 the guide, the feature branches follow.
const slot = (/** @type {number} */ index) => ({
  x: (index % COLUMNS) * COLUMN_STEP,
  y: Math.floor(index / COLUMNS) * ROW_STEP,
});
const position = new Map(features.map((f, i) => [idOf(f.key), slot(i + 2)]));

const cards = [
  note({
    id: ROOT,
    title: 'Cách dùng Card Atlas',
    summary: 'Tám việc chính và cách làm tốt nhất.',
    tags: ['hướng-dẫn'],
    ...slot(0),
    body: [
      h(2, 'Bản đồ này'),
      p(
        'Mỗi nhánh là một tính năng với năm phần: Khi nào dùng, Cách làm tốt, Tránh, Thử ngay và Xem mẫu.',
      ),
      alert(
        'info',
        'Mở mẫu được nêu ở phần "Xem mẫu" trong "Thư viện mẫu" để thấy cách làm thật. Muốn quay lại "Thư viện mẫu", bấm logo Card Atlas ở góc trên bên trái.',
      ),
    ],
  }),
  ...features.map((f) =>
    note({
      id: idOf(f.key),
      title: f.title,
      summary: f.summary,
      tags: f.tags,
      color: f.color,
      ...position.get(idOf(f.key)),
      body: [
        h(2, 'Khi nào dùng'),
        p(f.when),
        h(2, 'Cách làm tốt'),
        ul(f.good),
        h(2, 'Tránh'),
        ul(f.avoid),
        h(2, 'Thử ngay'),
        ol(f.tryIt),
        h(2, 'Xem mẫu'),
        p('Mở mẫu "' + f.sample + '" trong "Thư viện mẫu".'),
      ],
    }),
  ),
  guideNote({
    id: 'ht-guide',
    summary: 'Năm thao tác đầu tiên.',
    ...slot(1),
    steps: [
      'Bấm "Note Board" trên thanh công cụ để xem các note xếp thành lưới.',
      'Bấm "Mind Map" để quay lại bản đồ tỏa từ note gốc.',
      'Mở một nhánh bằng nút ↗ (mở Detail) và đọc năm phần của nó.',
      'Bấm logo Card Atlas ở góc trên bên trái để quay lại "Thư viện mẫu" và thử mẫu được gợi ý ở phần "Xem mẫu".',
      'Chọn note này rồi bấm biểu tượng loa để nghe phát âm tiếng Anh; bấm ✎ cạnh loa hoặc nút "Sửa phát âm" trong sidebar Định dạng để đổi lời đọc, giọng Mỹ/Anh và tốc độ.',
    ],
    speech: {
      text: 'Welcome to Card Atlas. Select a note, then press the speaker button to hear it read aloud.',
    },
  }),
];

const relations = [...features.map((f) => f.key), 'guide'].map((key, index) =>
  relation(ROOT, idOf(key), { id: 'ht-r' + index }),
);

const base = project({
  title: 'Cách dùng Card Atlas',
  description:
    'Bản đồ thực hành tốt: khi nào dùng từng tính năng, cách làm tốt, điều cần tránh và mẫu nên mở.',
  cards,
  relations,
});

// Note Board viewport (project.canvas): the grid spans about 1130x840; fit it to a 1000x800 stage
// with a margin so no row is cut when the view opens.
const GRID_WIDTH = (COLUMNS - 1) * COLUMN_STEP + 260;
const GRID_HEIGHT = 2 * ROW_STEP + 260;
const STAGE = { width: 1000, height: 800 };
const NOTE_BOARD_ZOOM = 0.8;
const converted = convertMind(base, ROOT, null).project;
converted.canvas = {
  zoom: NOTE_BOARD_ZOOM,
  position: {
    x: Math.round((STAGE.width - GRID_WIDTH * NOTE_BOARD_ZOOM) / 2),
    y: Math.round((STAGE.height - GRID_HEIGHT * NOTE_BOARD_ZOOM) / 2),
  },
};
await writeProject(OUT, converted);
console.log('Wrote ' + OUT + ' (' + cards.length + ' cards)');

// Preview: root in the middle, branches on an ellipse, mind-map look.
const CENTER = { x: 200, y: 150 };
const RADIUS = { x: 135, y: 95 };
const ROOT_TILE_WIDTH = 90;
const TILE_WIDTH = 64;
const TILE_HEIGHT = 26;
const papers = [...features.map((f) => f.color), PAPER.blue];
const spots = papers.map((_, i) => {
  const angle = (i / papers.length) * Math.PI * 2 - Math.PI / 2;
  return {
    x: Math.round(CENTER.x + RADIUS.x * Math.cos(angle)),
    y: Math.round(CENTER.y + RADIUS.y * Math.sin(angle)),
  };
});
await writePreview(PREVIEW, [
  ...spots.map((s) => svg.branch(CENTER.x, CENTER.y, s.x, s.y)),
  svg.tile(
    CENTER.x - ROOT_TILE_WIDTH / 2,
    CENTER.y - TILE_HEIGHT / 2,
    ROOT_TILE_WIDTH,
    PAPER.yellow,
  ),
  ...spots.map((s, i) =>
    svg.tile(s.x - TILE_WIDTH / 2, s.y - TILE_HEIGHT / 2, TILE_WIDTH, papers[i]),
  ),
  // A "?" badge on the root tells this guide apart from the learn-topic preview.
  `<circle cx="${CENTER.x + ROOT_TILE_WIDTH / 2}" cy="${CENTER.y - TILE_HEIGHT / 2}" r="12" fill="${PAPER.blue}" stroke="#23332D" stroke-width="2"/>`,
  `<text x="${CENTER.x + ROOT_TILE_WIDTH / 2}" y="${CENTER.y - TILE_HEIGHT / 2 + 5}" text-anchor="middle" fill="#23332D" font-family="sans-serif" font-size="16" font-weight="700">?</text>`,
]);
console.log('Wrote ' + PREVIEW);
