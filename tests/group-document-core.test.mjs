import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, setGroupDocument } from '../assets/js/graph/card-groups.js';
import { stage, validate } from '../assets/js/json/validator.js';
import { selectionFile } from '../assets/js/json/selection-export.js';
import { wordDocument } from '../assets/js/word-export/model.js';
import schema from '../assets/js/json/schema.js';

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const card = (id) => ({ id, title: 'Note ' + id, content: '', position: { x: 0, y: 0 } });
const documentOf = (...children) => ({
  version: 1,
  format: 'html-bs5',
  components: [{ tag: 'p', attributes: {}, children }],
});
const project = (group = {}) => ({
  version: '1.0',
  metadata: { title: 'Groups' },
  cards: [card('a'), card('b')],
  relations: [],
  extensions: {
    [GROUPS]: { groups: [{ id: 'g1', title: 'Group', cardIds: ['a', 'b'], ...group }] },
  },
});
const labels = {
  ungrouped: 'Other',
  links: 'Links',
  type: 'Type',
  tags: 'Tags',
  legacySource: 'Legacy',
  mermaidSource: 'Mermaid',
  remoteImage: 'Web image',
  image: 'Image',
  group: 'Group',
  contents: 'Contents',
  contentsHint: 'Hint',
  contentsTip: 'Tip',
};

test('a group may carry a Detail document like a note, and the schema describes it', () => {
  const p = project({ document: documentOf('About the group') });
  assert.deepEqual(validate(p).errors, []);
  assert.ok(
    schema.properties.extensions.properties[GROUPS].properties.groups.items.properties.document,
  );
  assert.ok(
    schema.properties.extensions.properties[GROUPS].properties.groups.items.properties.images,
  );
});

test('an invalid group document is rejected with the path of the group', () => {
  for (const bad of [
    { version: 2, format: 'html-bs5', components: [] },
    {
      version: 1,
      format: 'html-bs5',
      components: [{ tag: 'script', attributes: {}, children: [] }],
    },
    { version: 1, format: 'html-bs5', components: [], extra: true },
    'text',
  ]) {
    const { errors } = validate(project({ document: bad }));
    assert.ok(
      errors.some((e) => e.path === 'extensions.card-atlas:groups.groups[0].document'),
      JSON.stringify(bad),
    );
  }
});

test('group images follow the note rules: attachments must exist and be valid images', () => {
  const doc = {
    version: 1,
    format: 'html-bs5',
    components: [{ tag: 'img', attributes: { src: 'attachment:pic', alt: 'x' }, children: [] }],
  };
  assert.deepEqual(
    validate(
      project({
        document: doc,
        images: { pic: { name: 'p.png', mimeType: 'image/png', data: PNG } },
      }),
    ).errors,
    [],
  );
  assert.ok(validate(project({ document: doc })).errors.length);
  const broken = validate(
    project({
      document: doc,
      images: { pic: { name: 'p.png', mimeType: 'image/png', data: 'AAAA' } },
    }),
  );
  assert.ok(broken.errors.some((e) => e.path.endsWith('.images.pic')));
});

test('unknown fields on a group are still rejected', () => {
  assert.ok(validate(project({ detail: documentOf('x') })).errors.length);
});

test('the document survives a JSON round trip and a selection export', () => {
  const p = project({ document: documentOf('Kept') });
  assert.deepEqual(stage(JSON.stringify(p)).project.extensions[GROUPS], p.extensions[GROUPS]);
  const all = selectionFile(p, ['a', 'b']);
  assert.deepEqual(
    stage(all.text).project.extensions[GROUPS].groups[0].document,
    p.extensions[GROUPS].groups[0].document,
  );
});

test('setGroupDocument stores a copy, and an empty document or image map removes the field', () => {
  const p = project();
  const doc = documentOf('Text');
  setGroupDocument(p, 'g1', { document: doc, images: {} });
  const group = p.extensions[GROUPS].groups[0];
  assert.deepEqual(group.document, doc);
  assert.notEqual(group.document, doc);
  assert.equal('images' in group, false);
  setGroupDocument(p, 'g1', { document: { version: 1, format: 'html-bs5', components: [] } });
  assert.equal('document' in group, false);
  assert.throws(() => setGroupDocument(p, 'missing', { document: doc }));
});

test('Word and Markdown export print the group document below its description', () => {
  const p = project({
    description: 'Intro line',
    document: documentOf('Body of the group'),
  });
  const model = wordDocument(p, { labels });
  const pages = model.blocks.slice(model.blocks.findIndex((b) => b.type === 'page-break') + 1);
  const text = JSON.stringify(pages);
  assert.ok(text.includes('Body of the group'));
  assert.ok(text.indexOf('Intro line') < text.indexOf('Body of the group'));
  assert.ok(text.indexOf('Body of the group') < text.indexOf('Note a'), 'before the notes');
  assert.equal(
    JSON.stringify(wordDocument(project(), { labels }).blocks).includes('Body of'),
    false,
  );
});
