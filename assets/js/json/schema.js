import { COMMENTS, COMMENT_LIMITS } from '../graph/card-comments.js';
import {
  STATUS,
  STATUSES,
  STATUS_COLORS,
  STATUS_ID_PATTERN,
  STATUS_LIMITS,
} from '../graph/card-status.js';
import { SCHEDULE, TIMELINE, TIMELINE_INFO_LIMITS } from '../graph/timeline.js';
import { OWNER } from '../graph/card-scope.js';
import { SPEECH, SPEECH_LANGS, SPEECH_LIMITS } from '../graph/card-speech.js';
import { TITLE_ICON, ICON_LIMITS, ICON_DATA_URL_PATTERN } from '../graph/title-icon.js';
const schema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'Card Atlas Project 1.0',
  type: 'object',
  required: ['version', 'cards', 'relations'],
  additionalProperties: false,
  properties: {
    version: {
      const: '1.0',
    },
    metadata: {
      $ref: '#/$defs/metadata',
    },
    canvas: {
      $ref: '#/$defs/canvas',
    },
    cards: {
      type: 'array',
      maxItems: 500,
      items: {
        $ref: '#/$defs/card',
      },
    },
    relations: {
      type: 'array',
      maxItems: 2000,
      items: {
        $ref: '#/$defs/relation',
      },
    },
    extensions: {
      $ref: '#/$defs/extensions',
    },
  },
  $defs: {
    id: {
      type: 'string',
      minLength: 1,
      pattern: '^\\S(?:[\\s\\S]*\\S)?$',
    },
    color: {
      type: 'string',
      pattern: '^#[0-9a-fA-F]{6}$',
    },
    point: {
      type: 'object',
      additionalProperties: false,
      required: ['x', 'y'],
      properties: {
        x: {
          type: 'number',
        },
        y: {
          type: 'number',
        },
      },
    },
    size: {
      type: 'object',
      additionalProperties: false,
      required: ['width', 'height'],
      properties: {
        width: {
          type: 'number',
          exclusiveMinimum: 0,
        },
        height: {
          type: 'number',
          exclusiveMinimum: 0,
        },
      },
    },
    extensions: {
      type: 'object',
      propertyNames: {
        pattern: '^[a-zA-Z0-9][a-zA-Z0-9._-]*:.+$',
      },
    },
    metadata: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: {
          type: 'string',
        },
        description: {
          type: 'string',
        },
      },
    },
    canvas: {
      type: 'object',
      additionalProperties: false,
      properties: {
        zoom: {
          type: 'number',
          minimum: 0.1,
          maximum: 4,
        },
        position: {
          $ref: '#/$defs/point',
        },
      },
    },
    card: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'title'],
      properties: {
        id: {
          $ref: '#/$defs/id',
        },
        title: {
          type: 'string',
          pattern: '\\S',
        },
        summary: {
          type: 'string',
        },
        type: {
          type: 'string',
        },
        tags: {
          type: 'array',
          items: {
            type: 'string',
          },
        },
        content: {
          type: 'string',
          maxLength: 100000,
        },
        position: {
          $ref: '#/$defs/point',
        },
        size: {
          $ref: '#/$defs/size',
        },
        style: {
          type: 'object',
          additionalProperties: false,
          properties: {
            backgroundColor: {
              $ref: '#/$defs/color',
            },
            textColor: {
              $ref: '#/$defs/color',
            },
            borderColor: {
              $ref: '#/$defs/color',
            },
          },
        },
        extensions: {
          $ref: '#/$defs/extensions',
        },
      },
    },
    relation: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'source', 'target'],
      properties: {
        id: {
          $ref: '#/$defs/id',
        },
        source: {
          $ref: '#/$defs/id',
        },
        target: {
          $ref: '#/$defs/id',
        },
        label: {
          type: 'string',
        },
        description: {
          type: 'string',
        },
        type: {
          type: 'string',
        },
        style: {
          type: 'object',
          additionalProperties: false,
          properties: {
            color: {
              $ref: '#/$defs/color',
            },
            line: {
              enum: ['solid', 'dashed', 'dotted'],
            },
            arrow: {
              enum: ['none', 'start', 'end', 'both'],
            },
          },
        },
        extensions: {
          $ref: '#/$defs/extensions',
        },
      },
    },
  },
};

const object = (properties, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
schema.$defs.nodePresentation = object(
  {
    kind: { enum: ['card', 'text', 'image', 'image-text'] },
    coverImageId: { type: 'string', minLength: 1 },
    imageFit: { enum: ['contain', 'cover'] },
    imageAlt: { type: 'string' },
  },
  ['kind'],
);
schema.$defs.nodePresentation.allOf = [
  {
    if: { properties: { kind: { enum: ['image', 'image-text'] } } },
    then: { required: ['coverImageId'] },
  },
];
schema.$defs.mindView = object({
  positions: { type: 'object', additionalProperties: { $ref: '#/$defs/point' } },
  sizes: { type: 'object', additionalProperties: { $ref: '#/$defs/size' } },
  viewport: object(
    { zoom: { type: 'number', minimum: 0.1, maximum: 4 }, position: { $ref: '#/$defs/point' } },
    ['zoom', 'position'],
  ),
});
const scheduleDate = { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' };
// Membership in the project's status list is checked by statusIssues (validator.js).
const statusId = {
  type: 'string',
  pattern: STATUS_ID_PATTERN.source,
  maxLength: STATUS_LIMITS.id,
};
const extensions = (properties) => ({ ...schema.$defs.extensions, properties });
schema.properties.extensions = extensions({
  'card-atlas:groups': object(
    {
      groups: {
        type: 'array',
        maxItems: 250,
        items: object(
          {
            id: { $ref: '#/$defs/id' },
            title: { type: 'string', pattern: '\\S', maxLength: 120 },
            cardIds: {
              type: 'array',
              minItems: 0,
              maxItems: 500,
              uniqueItems: true,
              items: { $ref: '#/$defs/id' },
            },
            description: { type: 'string', maxLength: 500 },
            parentId: { $ref: '#/$defs/id' },
            // Absent status means derived from the member notes (Auto); background colour is used
            // by the Timeline group node only.
            status: statusId,
            style: object({ backgroundColor: { $ref: '#/$defs/color' } }, ['backgroundColor']),
            // Same shape as a note's card-atlas:document and card-atlas:images; the content is
            // checked by documentIssues and imageAttachmentIssues (validator.js).
            document: { type: 'object' },
            images: { type: 'object' },
            links: {
              type: 'array',
              maxItems: 500,
              items: object({ id: { $ref: '#/$defs/id' }, source: { $ref: '#/$defs/id' } }, [
                'id',
                'source',
              ]),
            },
          },
          ['id', 'title', 'cardIds'],
        ),
      },
    },
    ['groups'],
  ),
  [TIMELINE]: object(
    {
      version: { const: 1 },
      title: { type: 'string', pattern: '\\S', maxLength: TIMELINE_INFO_LIMITS.title },
      description: {
        type: 'string',
        pattern: '\\S',
        maxLength: TIMELINE_INFO_LIMITS.description,
      },
    },
    ['version'],
  ),
  [STATUSES]: object(
    {
      items: {
        type: 'array',
        minItems: 1,
        maxItems: STATUS_LIMITS.count,
        items: object(
          {
            id: statusId,
            label: { type: 'string', pattern: '\\S', maxLength: STATUS_LIMITS.label },
            color: { enum: [...STATUS_COLORS] },
          },
          ['id', 'color'],
        ),
      },
    },
    ['items'],
  ),
  'card-atlas:views': object({ mindMap: { $ref: '#/$defs/mindView' } }),
  'card-atlas:mind-map': object({
    rootId: { $ref: '#/$defs/id' },
    boardRoots: {
      type: 'object',
      propertyNames: { $ref: '#/$defs/id' },
      additionalProperties: { $ref: '#/$defs/id' },
    },
  }),
});
schema.$defs.card.properties.extensions = extensions({
  'card-atlas:typography': object(
    Object.fromEntries(
      ['title', 'summary', 'type'].map((field) => [
        field,
        object({
          fontSize: { type: 'number', minimum: 8, maximum: 72 },
          color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
          fontFamily: { enum: ['system', 'serif', 'mono'] },
        }),
      ]),
    ),
  ),
  'card-atlas:metadata': object({
    createdDate: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' },
    pinned: { type: 'boolean' },
    createdAt: {
      type: 'string',
      pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$',
    },
  }),
  [COMMENTS]: object(
    {
      version: { const: 1 },
      items: {
        type: 'array',
        maxItems: COMMENT_LIMITS.items,
        items: object(
          {
            id: { $ref: '#/$defs/id' },
            createdAt: { type: 'string' },
            text: { type: 'string', minLength: 1, maxLength: COMMENT_LIMITS.text, pattern: '\\S' },
          },
          ['id', 'createdAt', 'text'],
        ),
      },
    },
    ['version', 'items'],
  ),
  [STATUS]: object({ value: statusId }, ['value']),
  [SCHEDULE]: object({ start: scheduleDate, end: scheduleDate }, ['start']),
  [OWNER]: object({ nodeId: { $ref: '#/$defs/id' } }, ['nodeId']),
  // Decodable base64 and safe SVG markup are checked by titleIconIssues (validator.js).
  [TITLE_ICON]: object(
    {
      src: { type: 'string', pattern: ICON_DATA_URL_PATTERN, maxLength: ICON_LIMITS.dataUrl },
    },
    ['src'],
  ),
  [SPEECH]: object(
    {
      text: { type: 'string', minLength: 1, maxLength: SPEECH_LIMITS.text, pattern: '\\S' },
      lang: { enum: [...SPEECH_LANGS] },
      rate: { type: 'number', minimum: SPEECH_LIMITS.rateMin, maximum: SPEECH_LIMITS.rateMax },
    },
    ['text'],
  ),
  'card-atlas:node': { $ref: '#/$defs/nodePresentation' },
  'card-atlas:appearance': object({
    radius: { type: 'number', minimum: 0, maximum: 100 },
    borderWidth: { type: 'number', minimum: 0, maximum: 8 },
    titleFontSize: { type: 'number', minimum: 12, maximum: 72 },
    align: { enum: ['left', 'center', 'right'] },
    shadow: { enum: ['none', 'soft'] },
    backgroundTransparent: { type: 'boolean' },
    borderTransparent: { type: 'boolean' },
    shape: {
      enum: [
        'rectangle',
        'rounded',
        'square',
        'circle',
        'ellipse',
        'diamond',
        'triangle',
        'hexagon',
        'star',
        'heart',
        'octagon',
        'arrow',
        'isosceles-triangle',
        'right-triangle',
      ],
    },
    sizeMode: { enum: ['manual', 'fit'] },
  }),
});
schema.$defs.relation.properties.extensions = extensions({
  'card-atlas:edge': object(
    {
      route: { enum: ['curved', 'straight', 'orthogonal', 'zigzag'] },
      modes: object({ card: { enum: ['auto', 'manual'] }, mind: { enum: ['auto', 'manual'] } }),
      adjustments: object({
        card: { type: 'number', minimum: -2000, maximum: 2000 },
        mind: { type: 'number', minimum: -2000, maximum: 2000 },
      }),
      corners: object(
        Object.fromEntries(
          ['card', 'mind'].map((view) => [
            view,
            object(
              {
                axis: { enum: ['horizontal', 'vertical'] },
                source: object(
                  {
                    x: { type: 'number', minimum: -10000, maximum: 10000 },
                    y: { type: 'number', minimum: -10000, maximum: 10000 },
                  },
                  ['x', 'y'],
                ),
                target: object(
                  {
                    x: { type: 'number', minimum: -10000, maximum: 10000 },
                    y: { type: 'number', minimum: -10000, maximum: 10000 },
                  },
                  ['x', 'y'],
                ),
              },
              ['axis', 'source', 'target'],
            ),
          ]),
        ),
      ),
    },
    ['route'],
  ),
  'card-atlas:mind-map': object(
    { kind: { enum: ['branch', 'reference'] }, color: { $ref: '#/$defs/color' } },
    ['kind'],
  ),
});
export default schema;
