// Generates the weekly notes journal Note Board example (Sổ ghi chép tuần) and its blank skeleton, with
// their gallery previews: assets/data/templates/notes-journal*.json and assets/images/templates/notes-journal*.svg.
import {
  PAPER,
  h,
  p,
  ul,
  ol,
  alert,
  table,
  note,
  relation,
  group,
  guideNote,
  project,
  writeProject,
  svg,
  writePreview,
} from './example-kit.mjs';

const DATA_DIR = 'assets/data/templates/';
const IMAGE_DIR = 'assets/images/templates/';
const COLUMN_STEP = 270;
const ROW_STEP = 270;
// Nested frames pad 28px at the sides and 60px on top, so these steps leave a 16px gap between frames.
const FRAME_STEP_X = 602;
const FRAME_ROW_Y = [0, 364];
const SIDE_X = -340;
const SIDE_STEP = 270;
const ARROW = '#64748b';

/**
 * Frames sit in a 2x2 grid: the two single-row frames (Ghi nhanh, Tài liệu tham khảo) on top, the two
 * three-note frames (Việc tuần này, Nhật ký) below, so each idea frame sits directly above its task
 * frame. Notes fill a frame two per row. The side column (x < 0) stays outside every frame.
 */
const FRAME_CELLS = [
  [0, 0],
  [0, 1],
  [1, 1],
  [1, 0],
];
const inFrame = (frame, slot) => {
  const [column, row] = FRAME_CELLS[frame];
  return {
    x: column * FRAME_STEP_X + (slot % 2) * COLUMN_STEP,
    y: FRAME_ROW_Y[row] + Math.floor(slot / 2) * ROW_STEP,
  };
};
const side = (row) => ({ x: SIDE_X, y: row * SIDE_STEP });

// --- Weekly journal: Sổ ghi chép tuần -------------------------------------------------------
const exampleCards = [
  note({
    id: 'nj-idea-1',
    title: 'Ý tưởng bài viết',
    summary: 'Viết về cách ghi chú một ý một note.',
    tags: ['ý-tưởng'],
    ...inFrame(0, 0),
    body: [h(2, 'Ý chính'), p('Mỗi note chỉ giữ một ý để dễ tìm lại và dễ nối với việc cần làm.')],
  }),
  note({
    id: 'nj-idea-2',
    title: 'Câu hỏi cho buổi họp',
    summary: 'Ba câu hỏi cần hỏi nhóm vào thứ Hai.',
    tags: ['ý-tưởng'],
    ...inFrame(0, 1),
    body: [
      h(2, 'Câu hỏi'),
      ol(['Ai nhận việc này?', 'Hạn chót là khi nào?', 'Cần tài liệu gì thêm?']),
    ],
  }),
  note({
    id: 'nj-task-1',
    title: 'Viết dàn ý bài viết',
    summary: 'Chia bài thành ba phần và liệt kê ví dụ.',
    tags: ['việc-tuần'],
    ...inFrame(1, 0),
    color: PAPER.blue,
    status: 'new',
    body: [h(2, 'Việc cần làm'), ul(['Chọn ba ví dụ', 'Viết mở bài', 'Nhờ bạn đọc thử'])],
  }),
  note({
    id: 'nj-task-2',
    title: 'Chuẩn bị câu hỏi họp',
    summary: 'Chốt danh sách câu hỏi trước thứ Hai.',
    tags: ['việc-tuần'],
    ...inFrame(1, 1),
    color: PAPER.blue,
    status: 'in-progress',
    comments: ['Đã thống nhất chỉ hỏi ba câu để buổi họp ngắn gọn.'],
    body: [h(2, 'Việc cần làm'), p('Rà lại ba câu hỏi và gửi trước cho cả nhóm.')],
  }),
  note({
    id: 'nj-task-3',
    title: 'Đọc xong chương hai',
    summary: 'Đọc và ghi lại ba điều rút ra.',
    tags: ['việc-tuần'],
    ...inFrame(1, 2),
    color: PAPER.blue,
    status: 'done',
    body: [h(2, 'Kết quả'), p('Đã đọc xong; điều rút ra nằm trong nhật ký ngày 24/11.')],
  }),
  note({
    id: 'nj-log-1',
    title: 'Thứ Hai · họp nhóm',
    summary: 'Học được cách chia việc theo tuần.',
    tags: ['nhật-ký'],
    ...inFrame(2, 0),
    color: PAPER.green,
    createdDate: '2026-11-23',
    body: [h(2, 'Điều đã học'), p('Chia việc thành phần nhỏ giúp mọi người dễ nhận hơn.')],
  }),
  note({
    id: 'nj-log-2',
    title: 'Thứ Ba · đọc sách',
    summary: 'Ghi chú ngắn nhớ lâu hơn chép nguyên văn.',
    tags: ['nhật-ký'],
    ...inFrame(2, 1),
    color: PAPER.green,
    createdDate: '2026-11-24',
    body: [h(2, 'Điều đã học'), p('Viết lại bằng lời của mình thay vì chép lại nguyên văn.')],
  }),
  note({
    id: 'nj-log-3',
    title: 'Thứ Tư · thử nghiệm',
    summary: 'Một cách thử nhỏ cho thấy vấn đề sớm hơn.',
    tags: ['nhật-ký'],
    ...inFrame(2, 2),
    color: PAPER.green,
    createdDate: '2026-11-25',
    body: [h(2, 'Điều đã học'), p('Thử trên một mẫu nhỏ trước khi làm cho toàn bộ.')],
  }),
  note({
    id: 'nj-ref-1',
    title: 'Sách về ghi chú',
    summary: 'Chương hai nói về ghi chú một ý một note.',
    tags: ['tham-khảo'],
    ...inFrame(3, 0),
    color: PAPER.rose,
    body: [
      h(2, 'Nguồn'),
      table(
        ['Mục', 'Chi tiết'],
        [
          ['Tên', 'Cách ghi chú hiệu quả'],
          ['Đọc', 'Chương 2'],
        ],
      ),
    ],
  }),
  note({
    id: 'nj-ref-2',
    title: 'Bài viết về buổi họp',
    summary: 'Gợi ý cách đặt câu hỏi ngắn gọn.',
    tags: ['tham-khảo'],
    ...inFrame(3, 1),
    color: PAPER.rose,
    body: [h(2, 'Nguồn'), ul(['Ba câu hỏi nên có trong mọi buổi họp', 'Cách ghi biên bản ngắn'])],
  }),
  note({
    id: 'nj-rules',
    title: 'Nguyên tắc ghi chép',
    summary: 'Hai nguyên tắc giữ sổ gọn và dễ tìm.',
    tags: ['nguyên-tắc'],
    ...side(1),
    color: PAPER.yellow,
    pinned: true,
    body: [
      h(2, 'Nhớ hai điều'),
      ul([
        'Một ý một note; tiêu đề khoảng sáu từ, chi tiết để trong Detail.',
        'Thẻ ngắn, viết thường, nối bằng dấu gạch ngang.',
      ]),
      alert('info', 'Note này đã ghim nên chỉ xem; bỏ ghim khi cần sửa.'),
    ],
  }),
  guideNote({
    id: 'nj-guide',
    summary: 'Sáu thao tác để làm quen với sổ ghi chép này.',
    ...side(0),
    steps: [
      'Chọn hai note trong khung "Ghi nhanh" rồi bấm "Tạo nhóm" để tạo một nhóm con.',
      'Bấm vào note "Thử nhanh" này (chưa thuộc nhóm nào) rồi bấm "Thêm vào nhóm…" để đưa vào một khung; bấm nút ↶ (Hoàn tác) để trả lại.',
      'Bấm nhãn trạng thái "Xong" trên note "Đọc xong chương hai" rồi chọn "Đang làm" (đóng Detail trước nếu đang mở).',
      'Bấm nút ↗ (mở Detail) ở note "Chuẩn bị câu hỏi họp", viết một "Comment" rồi bấm "Thêm".',
      'Note "Nguyên tắc ghi chép" đang ghim nên chỉ xem; bấm nút ↗ để mở Detail, nơi có nút "Bỏ ghim note" nếu muốn chỉnh.',
      'Bấm "Tìm note" và gõ "tuần" để tìm các việc trong tuần.',
    ],
  }),
];

const exampleGroups = [
  group({
    id: 'nj-g-quick',
    title: 'Ghi nhanh',
    description: 'Ý tưởng vừa nảy ra, chưa xử lý.',
    cardIds: ['nj-idea-1', 'nj-idea-2'],
  }),
  group({
    id: 'nj-g-week',
    title: 'Việc tuần này',
    description: 'Việc cần xong trong tuần, kèm trạng thái.',
    cardIds: ['nj-task-1', 'nj-task-2', 'nj-task-3'],
  }),
  group({
    id: 'nj-g-log',
    title: 'Nhật ký',
    description: 'Điều đã học mỗi ngày.',
    cardIds: ['nj-log-1', 'nj-log-2', 'nj-log-3'],
  }),
  group({
    id: 'nj-g-refs',
    title: 'Tài liệu tham khảo',
    description: 'Nguồn đã đọc và cần nhớ.',
    cardIds: ['nj-ref-1', 'nj-ref-2'],
  }),
];

const example = project({
  title: 'Sổ ghi chép tuần',
  description: 'Mẫu Note Board cho sổ ghi chép: ghi nhanh, việc trong tuần, nhật ký và tài liệu.',
  cards: exampleCards,
  groups: exampleGroups,
  relations: [
    relation('nj-idea-1', 'nj-task-1', { id: 'nj-r0', label: 'thành việc', color: ARROW }),
    relation('nj-idea-2', 'nj-task-2', { id: 'nj-r1', label: 'thành việc', color: ARROW }),
    relation('nj-log-1', 'nj-ref-2', {
      id: 'nj-r2',
      label: 'tham khảo',
      color: ARROW,
      line: 'dashed',
    }),
    relation('nj-log-2', 'nj-ref-1', {
      id: 'nj-r3',
      label: 'tham khảo',
      color: ARROW,
      line: 'dashed',
    }),
  ],
});

// --- Blank skeleton -------------------------------------------------------------------------
const blankSpecs = [
  ['quick', 'Ghi nhanh', 'Ý tưởng vừa nảy ra, chưa xử lý.', 'ý-tưởng', '[Ý tưởng]', PAPER.yellow],
  ['week', 'Việc tuần này', 'Việc cần xong trong tuần.', 'việc-tuần', '[Việc cần làm]', PAPER.blue],
  ['log', 'Nhật ký', 'Điều đã học mỗi ngày.', 'nhật-ký', '[Ngày · điều đã học]', PAPER.green],
  ['refs', 'Tài liệu tham khảo', 'Nguồn đã đọc.', 'tham-khảo', '[Nguồn tham khảo]', PAPER.rose],
];
const blankCards = blankSpecs.map(([key, , , tag, title, color], row) =>
  note({
    id: `njb-${key}`,
    title,
    summary: '[Một câu tóm tắt]',
    tags: [tag],
    ...inFrame(row, 0),
    color,
    body: [h(2, 'Nội dung'), p('[Viết chi tiết ở đây]')],
  }),
);
blankCards.push(
  guideNote({
    id: 'njb-guide',
    title: 'Cách điền mẫu',
    summary: 'Năm bước để biến mẫu thành sổ ghi chép của bạn.',
    ...side(0),
    steps: [
      'Bấm nút ↗ (mở Detail) ở từng note rồi thay phần trong ngoặc vuông [..] bằng nội dung của bạn.',
      'Cần thêm note vào một khung: thêm note mới, bấm vào note chưa có nhóm rồi bấm "Thêm vào nhóm…".',
      'Muốn thêm khung mới: chọn hai note chưa có nhóm rồi bấm "Tạo nhóm".',
      'Bấm "Tìm note" và gõ "[" để tìm các note chưa điền.',
      'Điền xong thì xóa note "Cách điền mẫu" này.',
    ],
  }),
);
const blank = project({
  title: '[Tên sổ ghi chép]',
  description: 'Mẫu Note Board trống cho sổ ghi chép: thay các phần trong ngoặc vuông.',
  cards: blankCards,
  groups: blankSpecs.map(([key, title, description]) =>
    group({ id: `njb-g-${key}`, title, description, cardIds: [`njb-${key}`] }),
  ),
});

// --- Previews (400x300) ---------------------------------------------------------------------
const FRAME_WIDTH = 176;
const FRAME_HEIGHTS = [70, 104];
const FRAME_MARGIN = 16;
const FRAME_TOP = 46;
const FRAME_GAP = 16;
const TILE_WIDTH = 74;
const TILE_INSET = 8;
const TILE_TOP = 24;
const TILE_HEIGHT = 26;
const TILE_ROW_STEP = 34;
const TILE_COLUMN_STEP = 84;
const ARROW_OVERLAP = 12;
const FRAME_LABELS = blankSpecs.map(([, title]) => title);
const PREVIEW_FONT_SIZE = 13;
const PAPERS = [PAPER.yellow, PAPER.blue, PAPER.green, PAPER.rose];

const frameX = (column) => FRAME_MARGIN + column * (FRAME_WIDTH + FRAME_GAP);
const frameY = (row) => FRAME_TOP + (row ? FRAME_HEIGHTS[0] + FRAME_GAP : 0);

/**
 * Four group frames in the same 2x2 cells as the real example (idea above tasks, references beside
 * them), each holding tiles in rows of two; `counts` gives tiles per group.
 */
function journalPreview(counts, placeholder, arrows) {
  const parts = [];
  counts.forEach((count, i) => {
    const [column, row] = FRAME_CELLS[i];
    const x = frameX(column);
    const y = frameY(row);
    parts.push(svg.frame(x, y, FRAME_WIDTH, FRAME_HEIGHTS[row], FRAME_LABELS[i]));
    for (let n = 0; n < count; n++) {
      const tileX = x + TILE_INSET + (n % 2) * TILE_COLUMN_STEP;
      const tileY = y + TILE_TOP + Math.floor(n / 2) * TILE_ROW_STEP;
      parts.push(svg.tile(tileX, tileY, TILE_WIDTH, PAPERS[i], { placeholder }));
    }
  });
  if (arrows) {
    // idea -> task straight down the left column, journal -> reference straight up the right one.
    const leftX = frameX(0) + TILE_INSET + TILE_WIDTH / 2;
    const rightX = frameX(1) + TILE_INSET + TILE_WIDTH / 2;
    const ideaBottom = frameY(0) + TILE_TOP + TILE_HEIGHT;
    const taskTop = frameY(1) + TILE_TOP;
    parts.push(
      svg.arrow(leftX, ideaBottom - ARROW_OVERLAP / 2, leftX, taskTop + ARROW_OVERLAP / 2),
    );
    parts.push(
      svg.arrow(rightX, taskTop + ARROW_OVERLAP / 2, rightX, ideaBottom - ARROW_OVERLAP / 2, {
        dashed: true,
      }),
    );
  }
  return parts;
}

await writeProject(DATA_DIR + 'notes-journal.json', example);
await writeProject(DATA_DIR + 'notes-journal-blank.json', blank);
/** The kit draws labels at 11px; gallery previews are shown small, so keep text at 13px or more. */
const legible = (parts) =>
  parts.map((part) => part.replace('font-size="11"', `font-size="${PREVIEW_FONT_SIZE}"`));
await writePreview(
  IMAGE_DIR + 'notes-journal.svg',
  legible(journalPreview([2, 3, 3, 2], false, true)),
);
await writePreview(
  IMAGE_DIR + 'notes-journal-blank.svg',
  legible(journalPreview([1, 1, 1, 1], true, false)),
);
console.log(
  `Wrote notes-journal (${example.cards.length} cards) and notes-journal-blank (${blank.cards.length} cards)`,
);
