// Generates the "learn a topic" Mind Map example (Học Git cơ bản) and its blank skeleton, with their
// gallery previews: assets/data/templates/learn-topic*.json and assets/images/templates/learn-topic*.svg.
import { convertMind } from '../assets/js/graph/convert-mind.js';
import {
  PAPER,
  h,
  p,
  ul,
  ol,
  alert,
  table,
  code,
  note,
  relation,
  guideNote,
  project,
  writeProject,
  svg,
  writePreview,
} from './example-kit.mjs';

const DATA_DIR = 'assets/data/templates/';
const IMAGE_DIR = 'assets/images/templates/';
const COLUMN_STEP = 380;
const ROW_STEP = 400;
const ARROW = '#64748b';

/** Note Board grid cell; Mind geometry comes from convertMind afterwards. */
const at = (column, row) => ({ x: column * COLUMN_STEP, y: row * ROW_STEP });

/** Parent -> child relations with ids `${prefix}-r<n>`. */
function branches(prefix, edges) {
  return edges.map(([source, target], n) =>
    relation(source, target, { id: `${prefix}-r${n}`, color: ARROW }),
  );
}

/** Converts the project to a Mind Map rooted at `rootId`; a failed conversion throws. */
const toMind = (data, rootId) => convertMind(data, rootId, null).project;

// --- Learn a topic: Học Git cơ bản ----------------------------------------------------------
const exampleCards = [
  note({
    id: 'lt-root',
    title: 'Học Git cơ bản',
    summary: 'Sáu chủ đề đủ để làm việc nhóm với Git trong một tuần.',
    tags: ['git', 'học-tập'],
    ...at(0, 3),
    body: [
      h(2, 'Mục tiêu'),
      p('Lưu lịch sử thay đổi, tách việc ra nhánh và gộp lại mà không mất mã của ai.'),
      h(2, 'Lộ trình'),
      ol([
        'Hiểu kho và commit',
        'Quen các lệnh hằng ngày',
        'Gộp nhánh, làm việc với remote',
        'Ôn tập đều',
      ]),
    ],
  }),
  note({
    id: 'lt-concepts',
    title: 'Khái niệm nền',
    summary: 'Kho, commit và nhánh là ba từ khóa của Git.',
    tags: ['khái-niệm'],
    ...at(1, 0),
    color: PAPER.green,
    body: [
      h(2, 'Ý chính'),
      p('Git lưu ảnh chụp của dự án sau mỗi commit; nhánh chỉ là một con trỏ tới commit.'),
    ],
  }),
  note({
    id: 'lt-repo',
    title: 'Kho & commit',
    summary: 'Kho chứa toàn bộ lịch sử; commit là một điểm lưu.',
    tags: ['khái-niệm'],
    ...at(2, 0),
    color: PAPER.green,
    status: 'done',
    speech: {
      text: 'A repository stores the whole history. A commit is a save point.',
      lang: 'en-GB',
    },
    body: [
      h(2, 'Cần nhớ'),
      ul([
        'Kho là thư mục có thêm thư mục .git',
        'Mỗi commit có mã băm và lời nhắn',
        'Commit nhỏ, lời nhắn rõ',
      ]),
    ],
  }),
  note({
    id: 'lt-branch',
    title: 'Nhánh',
    summary: 'Nhánh cho phép thử việc mới mà không động tới bản chính.',
    tags: ['khái-niệm'],
    ...at(2, 1),
    color: PAPER.green,
    status: 'done',
    speech: {
      text: 'A branch lets you try new work without touching the main branch.',
      rate: 0.8,
    },
    body: [
      h(2, 'Cần nhớ'),
      ul([
        'Nhánh mặc định thường tên main',
        'Tạo nhánh rẻ, nên tạo cho mỗi việc',
        'HEAD cho biết bạn đang ở nhánh nào',
      ]),
    ],
  }),
  note({
    id: 'lt-daily',
    title: 'Lệnh hằng ngày',
    summary: 'Năm lệnh dùng gần như mỗi ngày.',
    tags: ['lệnh'],
    ...at(1, 2),
    color: PAPER.blue,
    status: 'in-progress',
    speech: {
      text: 'Git status, git add, git commit with a clear message, git log, and git diff.',
    },
    body: [
      h(2, 'Vòng lặp một lần lưu'),
      code(
        'bash',
        'git status\ngit add .\ngit commit -m "Thêm trang đăng nhập"\ngit log --oneline\ngit diff',
      ),
    ],
  }),
  note({
    id: 'lt-merge',
    title: 'Gộp nhánh & xung đột',
    summary: 'Gộp nhánh việc về main và xử lý khi hai bên sửa cùng chỗ.',
    tags: ['gộp-nhánh'],
    ...at(1, 3),
    color: PAPER.blue,
    status: 'in-progress',
    body: [
      h(2, 'Hai cách gộp'),
      table(
        ['Cách', 'Khi nào dùng'],
        [
          ['merge', 'Giữ nguyên lịch sử của nhánh'],
          ['rebase', 'Muốn lịch sử thẳng, nhánh chưa chia sẻ'],
        ],
      ),
    ],
  }),
  note({
    id: 'lt-remote',
    title: 'Làm việc với remote',
    summary: 'Đẩy và kéo thay đổi với kho dùng chung.',
    tags: ['remote'],
    ...at(1, 4),
    color: PAPER.blue,
    status: 'new',
    body: [
      h(2, 'Ba việc'),
      ul([
        'clone để lấy kho về máy',
        'pull để cập nhật trước khi làm',
        'push để chia sẻ commit của bạn',
      ]),
    ],
  }),
  note({
    id: 'lt-mistakes',
    title: 'Lỗi hay gặp',
    summary: 'Những nhầm lẫn người mới thường mắc.',
    tags: ['lỗi'],
    ...at(1, 5),
    color: PAPER.rose,
    status: 'new',
    body: [
      h(2, 'Cẩn thận'),
      alert(
        'warning',
        'Không dùng push --force trên nhánh chung: bạn có thể xóa commit của người khác.',
      ),
      ul(['Quên git add trước khi commit', 'Commit thẳng lên main', 'Gộp khi chưa kéo bản mới']),
    ],
  }),
  note({
    id: 'lt-review',
    title: 'Ôn tập',
    summary: 'Tự kiểm tra rồi ôn cách quãng để nhớ lâu.',
    tags: ['ôn-tập'],
    ...at(1, 6),
    color: PAPER.yellow,
    body: [h(2, 'Cách ôn'), p('Làm bài tự kiểm tra trước, sau đó đặt lịch ôn theo bảng bên dưới.')],
  }),
  note({
    id: 'lt-quiz',
    title: 'Tự kiểm tra 5 câu',
    summary: 'Trả lời không nhìn tài liệu.',
    tags: ['ôn-tập'],
    ...at(2, 6),
    color: PAPER.yellow,
    status: 'new',
    body: [
      h(2, 'Năm câu hỏi'),
      ol([
        'Commit khác gì với lưu tệp?',
        'Tạo nhánh mới bằng lệnh nào?',
        'Khi nào dùng merge, khi nào rebase?',
        'Xung đột xuất hiện vì sao?',
        'Vì sao tránh push --force?',
      ]),
    ],
  }),
  note({
    id: 'lt-schedule',
    title: 'Lịch ôn cách quãng',
    summary: 'Ôn lại sau 1, 3 và 7 ngày.',
    tags: ['ôn-tập'],
    ...at(2, 7),
    color: PAPER.yellow,
    status: 'new',
    body: [
      h(2, 'Lịch gợi ý'),
      table(
        ['Lần', 'Sau', 'Việc làm'],
        [
          ['1', '1 ngày', 'Đọc lại ghi chú'],
          ['2', '3 ngày', 'Làm lại bài tự kiểm tra'],
          ['3', '7 ngày', 'Thực hành trên kho thử'],
        ],
      ),
    ],
  }),
  guideNote({
    id: 'lt-guide',
    summary: 'Sáu thao tác để làm quen với bản đồ học tập này.',
    ...at(0, 5),
    steps: [
      'Bấm "Sắp xếp Mind Map" để dàn lại các nhánh quanh chủ đề.',
      'Bấm nút ↗ (mở Detail) ở note "Lệnh hằng ngày" để đọc khối mã, rồi đóng Detail.',
      'Bấm nhãn trạng thái "Đang làm" trên note "Lệnh hằng ngày" rồi chọn "Xong".',
      'Bấm nút ↶ (Hoàn tác) nếu muốn quay lại trạng thái cũ.',
      'Bấm "Tìm note" và gõ "Ôn" để tìm các note ôn tập.',
      'Mũi tên nét đứt từ "Lỗi hay gặp" tới "Gộp nhánh & xung đột" là liên kết tham khảo, không phải nhánh.',
    ],
  }),
];

const exampleEdges = [
  ['lt-root', 'lt-concepts'],
  ['lt-concepts', 'lt-repo'],
  ['lt-concepts', 'lt-branch'],
  ['lt-root', 'lt-daily'],
  ['lt-root', 'lt-merge'],
  ['lt-root', 'lt-remote'],
  ['lt-root', 'lt-mistakes'],
  ['lt-root', 'lt-review'],
  ['lt-review', 'lt-quiz'],
  ['lt-review', 'lt-schedule'],
  ['lt-root', 'lt-guide'],
];

const example = toMind(
  project({
    title: 'Học Git cơ bản',
    description: 'Mẫu Mind Map để học một chủ đề: khái niệm, ví dụ, tự kiểm tra và lịch ôn.',
    cards: exampleCards,
    relations: branches('lt', exampleEdges),
  }),
  'lt-root',
);
// Added after the conversion so it stays a reference rather than a branch.
example.relations.push(
  relation('lt-mistakes', 'lt-merge', {
    id: 'lt-ref0',
    label: 'liên quan',
    color: ARROW,
    line: 'dashed',
  }),
);

// --- Blank skeleton -------------------------------------------------------------------------
const FILL_IN = '[Giải thích bằng lời của bạn]';
const blankConcepts = [1, 2, 3].map((n) =>
  note({
    id: `ltb-concept-${n}`,
    title: `[Khái niệm ${n}]`,
    summary: FILL_IN,
    tags: ['khái-niệm'],
    ...at(1, n - 1),
    color: PAPER.green,
    body: [h(2, 'Định nghĩa'), p(FILL_IN), h(2, 'Ví dụ'), p('[Một ví dụ cụ thể]')],
  }),
);
const blankCards = [
  note({
    id: 'ltb-root',
    title: '[Chủ đề bạn đang học]',
    summary: '[Mục tiêu của bạn khi học chủ đề này]',
    ...at(0, 2),
    body: [h(2, 'Mục tiêu'), p('[Bạn muốn làm được gì sau khi học?]')],
  }),
  ...blankConcepts,
  note({
    id: 'ltb-examples',
    title: '[Ví dụ & bài tập]',
    summary: '[Bài tập bạn sẽ làm để luyện]',
    ...at(1, 3),
    color: PAPER.blue,
    body: [h(2, 'Bài tập'), ol(['[Bài tập 1]', '[Bài tập 2]'])],
  }),
  note({
    id: 'ltb-quiz',
    title: '[Tự kiểm tra]',
    summary: '[Câu hỏi để thử trí nhớ]',
    ...at(1, 4),
    color: PAPER.rose,
    body: [h(2, 'Câu hỏi'), ol(['[Câu hỏi 1]', '[Câu hỏi 2]', '[Câu hỏi 3]'])],
  }),
  note({
    id: 'ltb-review',
    title: '[Lịch ôn]',
    summary: '[Khi nào bạn ôn lại]',
    ...at(1, 5),
    color: PAPER.yellow,
    body: [h(2, 'Lịch'), ul(['[Lần ôn 1]', '[Lần ôn 2]'])],
  }),
  guideNote({
    id: 'ltb-guide',
    title: 'Cách điền mẫu',
    summary: 'Năm bước để biến mẫu thành bản đồ học tập của bạn.',
    ...at(0, 4),
    steps: [
      'Bấm nút ↗ (mở Detail) ở note gốc rồi đổi tiêu đề "[Chủ đề bạn đang học]" thành chủ đề của bạn.',
      'Thay từng phần trong ngoặc vuông [..] ở mỗi note bằng nội dung của bạn.',
      'Cần thêm một nhánh: kéo từ chấm nối của note gốc hoặc chọn một mục trong “Thư viện note”.',
      'Bấm "Tìm note" và gõ "[" để tìm các note chưa điền.',
      'Điền xong thì xóa note "Cách điền mẫu" này.',
    ],
  }),
];
const blankEdges = [
  ['ltb-root', 'ltb-concept-1'],
  ['ltb-root', 'ltb-concept-2'],
  ['ltb-root', 'ltb-concept-3'],
  ['ltb-root', 'ltb-examples'],
  ['ltb-root', 'ltb-quiz'],
  ['ltb-root', 'ltb-review'],
  ['ltb-root', 'ltb-guide'],
];
const blank = toMind(
  project({
    title: '[Chủ đề bạn đang học]',
    description: 'Mẫu Mind Map trống để học một chủ đề: thay các phần trong ngoặc vuông.',
    cards: blankCards,
    relations: branches('ltb', blankEdges),
  }),
  'ltb-root',
);

// --- Previews (400x300) ---------------------------------------------------------------------
const ROOT_TILE = { x: 150, y: 137, w: 100 };
const BRANCH_TILE_WIDTH = 78;
const BRANCH_MARGIN = 16;
const BRANCH_AREA_TOP = 20;
const BRANCH_AREA_HEIGHT = 260;
const TILE_HEIGHT = 26;
const TILE_MID = TILE_HEIGHT / 2;
const PREVIEW_FONT_SIZE = 13;
const LEFT_X = BRANCH_MARGIN;
const RIGHT_X = 400 - BRANCH_MARGIN - BRANCH_TILE_WIDTH;

/** Preview of a root tile with branch tiles on both sides; `papers` has one colour per branch. */
function mindPreview(papers, placeholder) {
  const parts = [];
  const gap = BRANCH_AREA_HEIGHT / Math.ceil(papers.length / 2);
  papers.forEach((paper, i) => {
    const left = i % 2 === 0;
    const x = left ? LEFT_X : RIGHT_X;
    const y = BRANCH_AREA_TOP + Math.floor(i / 2) * gap + (gap - TILE_HEIGHT) / 2;
    const fromX = left ? x + BRANCH_TILE_WIDTH : x;
    const toX = left ? ROOT_TILE.x : ROOT_TILE.x + ROOT_TILE.w;
    parts.push(svg.branch(fromX, y + TILE_MID, toX, ROOT_TILE.y + TILE_MID));
    parts.push(svg.tile(x, y, BRANCH_TILE_WIDTH, paper, { placeholder }));
  });
  parts.push(svg.tile(ROOT_TILE.x, ROOT_TILE.y, ROOT_TILE.w, PAPER.yellow, { placeholder }));
  return parts;
}

const examplePapers = [
  PAPER.green,
  PAPER.blue,
  PAPER.blue,
  PAPER.blue,
  PAPER.rose,
  PAPER.yellow,
  PAPER.blue,
];
const blankPapers = [
  PAPER.green,
  PAPER.green,
  PAPER.green,
  PAPER.blue,
  PAPER.rose,
  PAPER.yellow,
  PAPER.blue,
];

await writeProject(DATA_DIR + 'learn-topic.json', example);
await writeProject(DATA_DIR + 'learn-topic-blank.json', blank);
/** The kit draws placeholder text at 11px; gallery previews are shown small, so use 13px or more. */
const legible = (parts) =>
  parts.map((part) => part.replace('font-size="11"', `font-size="${PREVIEW_FONT_SIZE}"`));
await writePreview(IMAGE_DIR + 'learn-topic.svg', legible(mindPreview(examplePapers, false)));
await writePreview(IMAGE_DIR + 'learn-topic-blank.svg', legible(mindPreview(blankPapers, true)));
console.log(
  `Wrote learn-topic (${example.cards.length} cards) and learn-topic-blank (${blank.cards.length} cards)`,
);
