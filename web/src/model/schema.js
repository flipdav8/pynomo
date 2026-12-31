// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// What the form offers: the main settings of each block and scale. Every other
// pynomo setting can be added by name through "More settings".
import { AXIS_DEFAULTS, SCALE_TYPES } from '../engine/axis.js';
import { ATOM_DEFAULTS } from '../engine/blocks.js';
import { GRID_BOX_DEFAULTS } from '../engine/gridbox.js';
import { GRID_DEFAULTS } from '../engine/grid.js';

const f = (key, label, type = 'number', more = {}) => ({ key, label, type, ...more });
const size = [f('width', 'Width', 'number', { unit: 'cm', def: 10 }), f('height', 'Height', 'number', { unit: 'cm', def: 10 })];
const mirror = [f('mirror_x', 'Flip left to right', 'bool'), f('mirror_y', 'Flip upside down', 'bool')];
const scale = (key, label, fns = [['function', 'u']]) => ({ key, label, fns });

export const BLOCKS = {
  type_1: { name: 'Three parallel scales', formula: 'F_1(u)+F_2(v)+F_3(w)=0', fields: [...size, f('proportion', 'Scale 1 to scale 3 ratio', 'number', { def: 1 }), ...mirror], scales: [scale('f1_params', 'Scale 1'), scale('f2_params', 'Scale 2'), scale('f3_params', 'Scale 3')] },
  type_2: { name: 'N or Z chart', formula: 'F_1(u)=F_2(v)\\,F_3(w)', fields: [...size, ...mirror], scales: [scale('f1_params', 'Scale 1'), scale('f2_params', 'Scale 2 (diagonal)'), scale('f3_params', 'Scale 3')] },
  type_3: { name: 'Any number of parallel scales', formula: 'F_1(u_1)+F_2(u_2)+\\dots+F_N(u_N)=0', fields: [...size, f('reference_padding', 'Shorten turning lines by', 'number', { def: 0.2 }), ...mirror], list: 'f_params' },
  type_4: { name: 'Proportion', formula: '\\frac{F_1(u_1)}{F_2(u_2)}=\\frac{F_3(u_3)}{F_4(u_4)}', fields: [...size, f('padding', 'Scale length', 'number', { def: 0.9 }), f('float_axis', 'Scales that adjust', 'select', { options: ['F1 or F2', 'F3 or F4'], def: 'F1 or F2' }), ...mirror], scales: [1, 2, 3, 4].map((i) => scale(`f${i}_params`, `Scale ${i}`)) },
  type_5: { name: 'Contour chart', formula: 'F_1(v)=F_2(x,u)', contour: true, fields: [
    ...size, f('u_func', 'Height for u', 'func', { args: 'u', def: 'lambda u: u' }), f('v_func', 'Height for x and v', 'func', { args: 'x, v', def: 'lambda x, v: x + v' }),
    f('u_values', 'Values of u', 'expr'), f('v_values', 'Values of v', 'expr'), f('u_title', 'Title of u', 'text'), f('v_title', 'Title of v', 'text'),
    f('manual_x_scale', 'Set the x range by hand', 'bool'), f('x_min', 'x from'), f('x_max', 'x to'),
    f('wd_func', 'x for the lower scale', 'func', { args: 'u' }), f('wd_func_inv', 'Inverse of that function', 'func', { args: 'x' }), f('wd_title', 'Title of the lower scale', 'text'),
    f('scale_type_wd', 'Lower scale', 'select', { options: SCALE_TYPES, def: 'linear' }), f('wd_tick_levels', 'Tick levels, lower scale', 'number', { def: 0 }), f('wd_tick_text_levels', 'Label levels, lower scale', 'number', { def: 0 }),
    f('u_tag', 'Tag of the u scale', 'text', { def: 'none' }), f('wd_tag', 'Tag of the lower scale', 'text', { def: 'none' }),
    f('horizontal_guides', 'Horizontal guide lines', 'bool'), f('vertical_guides', 'Vertical guide lines', 'bool', { on: true }), ...mirror], scales: [] },
  type_6: { name: 'Ladder between two scales', formula: 'u=u', fields: [f('type', 'Shape', 'select', { options: ['parallel', 'orthogonal'], def: 'parallel' }), ...size, f('curve_const', 'Curve of the rungs', 'number', { def: 0 }), f('x_empty', 'Empty part across', 'number', { def: 0.2 }), f('y_empty', 'Empty part up', 'number', { def: 0.2 }), ...mirror], scales: [scale('f1_params', 'First scale'), scale('f2_params', 'Second scale')] },
  type_7: { name: 'Reciprocal scales at an angle', formula: '\\frac{1}{F_1(u)}+\\frac{1}{F_2(v)}=\\frac{1}{F_3(w)}', fields: [f('width_1', 'Length of scale 1', 'number', { unit: 'cm', def: 10 }), f('angle_u', 'Angle to scale 1', 'number', { unit: '°', def: 45 }), f('angle_v', 'Angle to scale 2', 'number', { unit: '°', def: 45 }), ...mirror], scales: [1, 2, 3].map((i) => scale(`f${i}_params`, `Scale ${i}`)) },
  type_8: { name: 'Single scale', formula: 'y=F(u)', fields: [f('length', 'Length', 'number', { unit: 'cm', def: 10 }), ...mirror], scales: [scale('f_params', 'Scale')] },
  type_9: { name: 'Determinant', formula: '\\begin{vmatrix}F_1(u)&G_1(u)&H_1(u)\\\\F_2(v)&G_2(v)&H_2(v)\\\\F_3(w)&G_3(w)&H_3(w)\\end{vmatrix}=0', fields: [...size, f('transform_ini', 'Spread scales 1 and 3 to the corners', 'bool'), ...mirror], scales: [1, 2, 3].map((i) => scale(`f${i}_params`, `Scale ${i}`, [['f', 'u'], ['g', 'u'], ['h', 'u']])) },
  type_10: { name: 'Curved middle scale', formula: 'F_1(u)+F_2(v)\\,F_3(w)+F_4(w)=0', fields: [...size, ...mirror], scales: [scale('f1_params', 'Scale 1'), scale('f2_params', 'Scale 2'), scale('f3_params', 'Scale 3', [['function_3', 'u'], ['function_4', 'u']])] },
};

const FN = { function: 'Function', f: 'f', g: 'g', h: 'h', function_3: 'Function F3', function_4: 'Function F4' };
export const scaleFields = (fns, block) => [
  f('title', 'Title', 'text'),
  ...fns.map(([k, args]) => f(k, FN[k], 'func', { args, def: `lambda ${args}: ${args}` })),
  f('u_min', 'From'), f('u_max', 'To'),
  ...(block === 'type_9' ? [f('u_min_trafo', 'From, for the corners'), f('u_max_trafo', 'To, for the corners')] : []),
  f('scale_type', 'Scale', 'select', { options: SCALE_TYPES, def: 'linear' }),
  f('tick_side', 'Labels on the', 'select', { options: ['right', 'left'], def: 'right' }),
  f('tick_levels', 'Tick levels', 'number', { def: 4 }), f('tick_text_levels', 'Label levels', 'number', { def: 3 }),
  f('manual_axis_data', 'Values to mark', 'expr', { when: (get) => /manual/.test(get('scale_type')) }),
  f('tag', 'Tag', 'text', { def: 'none', help: 'Scales with the same tag are placed on top of each other. That is how blocks are joined.' }),
];
export const gridFields = [
  f('title', 'Title', 'text'), ...['f_grid', 'g_grid', 'h_grid'].map((k) => f(k, k[0], 'func', { args: 'u, v' })),
  f('u_start', 'u from'), f('u_stop', 'u to'), f('u_values', 'Values of u', 'expr'), f('v_start', 'v from'), f('v_stop', 'v to'), f('v_values', 'Values of v', 'expr'), f('tag', 'Tag', 'text', { def: 'none' }),
];
export const PAGE = [f('paper_width', 'Width', 'number', { unit: 'cm', def: 20 }), f('paper_height', 'Height', 'number', { unit: 'cm', def: 20 })];
export const TITLE = [f('title_str', 'Text', 'text', { def: '' }), f('title_x', 'Centre x', 'number', { unit: 'cm' }), f('title_y', 'y', 'number', { unit: 'cm' }), f('title_box_width', 'Line width', 'number', { unit: 'cm' }), f('title_color', 'Colour', 'color')];
export const EXTRA_TEXT = [f('text', 'Text', 'text'), f('x', 'x', 'number', { unit: 'cm' }), f('y', 'y', 'number', { unit: 'cm' }), f('width', 'Line width', 'number', { unit: 'cm', def: 5 })];

const show = (v) => {
  if (v === null || v === undefined) return 'None';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (typeof v === 'string') return v.includes('\\') || v.includes("'") ? `r"${v}"` : `'${v}'`;
  if (typeof v === 'function') return 'lambda u: u';
  if (v.$name) return `pyx.${{ rgb: 'color.', cmyk: 'color.', gray: 'color.', size: 'text.', linewidth: 'style.' }[v.$name.split('.')[0]] ?? ''}${v.$name}`;
  if (Array.isArray(v)) return `[${v.map(show).join(', ')}]`;
  if (v instanceof Map || typeof v === 'object') return '{}';
  return String(v);
};
const list = (o, skip = []) => Object.entries(o).filter(([k]) => !skip.includes(k)).map(([k, v]) => [k, show(v)]).sort((a, b) => a[0].localeCompare(b[0]));
/** Names and default values offered under "More settings". */
export const MORE = {
  page: list({ draw_isopleths: true, make_grid: false, draw_lines: false, line_params: [], isopleth_params: [], pre_func: null, post_func: null }).map(([k, v]) => [k, {
    line_params: "[{'coords': [[0, 0, 5, 5]]}]", isopleth_params: "[{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.05}]", make_grid: 'True', draw_lines: 'True', draw_isopleths: 'False',
    pre_func: 'lambda c: c.stroke(pyx.path.rect(0, 0, 1, 1))', post_func: 'lambda c: c.stroke(pyx.path.rect(0, 0, 1, 1))',
  }[k] ?? v]),
  block: list({ isopleth_values: [], reference_padding: 0.2, reference_titles: [], reference_color: null, ladder_color: null, ignore_transforms: false }).map(([k, v]) => [k, /color/.test(k) ? 'pyx.color.rgb.black' : v]),
  contour: list(GRID_BOX_DEFAULTS),
  scale: list({ ...AXIS_DEFAULTS, ...ATOM_DEFAULTS, extra_titles: [], extra_params: [] }, ['ID', 'F', 'G', 'grid']).map(([k, v]) => [k, {
    extra_params: "[{'u_min': 1.0, 'u_max': 2.0, 'tick_levels': 5}]", extra_titles: "[{'text': 'note', 'dx': 1.0, 'dy': 1.0, 'width': 5}]",
  }[k] ?? v]),
  grid: list(GRID_DEFAULTS),
};

export const NAMED_COLORS = { black: 'rgb.black', red: 'rgb.red', green: 'rgb.green', blue: 'rgb.blue' };

const S = (title, from, to, extra = '', fn = "'function': lambda u: u") => `{'u_min': ${from}, 'u_max': ${to}, ${fn}, 'title': '${title}', 'tick_levels': 3, 'tick_text_levels': 2${extra}}`;
const B = (type, body) => `{\n    'block_type': '${type}',\n    ${body.join(',\n    ')},\n}`;
const wh = ["'width': 10.0", "'height': 10.0"];
/** A small working block of each type. */
export const NEW_BLOCK = {
  type_1: B('type_1', [...wh, `'f1_params': ${S('$a$', '0.0', '10.0')}`, `'f2_params': ${S('$b$', '0.0', '10.0')}`, `'f3_params': ${S('$a+b$', '0.0', '20.0', '', "'function': lambda u: -u")}`, "'isopleth_values': [[4.0, 'x', 10.0]]"]),
  type_2: B('type_2', [...wh, `'f1_params': ${S('$a$', '1.0', '10.0')}`, `'f2_params': ${S('$b$', '1.0', '10.0', ", 'scale_type': 'log smart'")}`, `'f3_params': ${S('$a/b$', '0.0', '10.0')}`, "'isopleth_values': [[6.0, 2.0, 'x']]"]),
  type_3: B('type_3', [...wh, `'f_params': [\n        ${['a', 'b', 'c'].map((t) => S(`$${t}$`, '0.0', '10.0')).join(',\n        ')},\n        ${S('$a+b+c$', '0.0', '30.0', '', "'function': lambda u: -u")}]`, "'isopleth_values': [[3.0, 4.0, 5.0, 'x']]"]),
  type_4: B('type_4', [...wh, ...[1, 2, 3, 4].map((i) => `'f${i}_params': ${S(`$u_${i}$`, '1.0', '5.0')}`), "'isopleth_values': [[4.0, 2.0, 3.0, 'x']]"]),
  type_5: B('type_5', [...wh, "'u_func': lambda u: u", "'v_func': lambda x, v: x * v", "'u_values': [2.0, 4.0, 6.0, 8.0, 10.0]", "'v_values': [1.0, 2.0, 3.0, 5.0]", "'manual_x_scale': True", "'x_min': 1.0", "'x_max': 10.0", "'u_title': '$u$'", "'v_title': '$v$'", "'wd_title': '$x$'", "'wd_tick_levels': 3", "'wd_tick_text_levels': 2", "'isopleth_values': [[6.0, 2.0, 'x']]"]),
  type_6: B('type_6', ["'type': 'parallel'", "'width': 5.0", "'height': 10.0", `'f1_params': ${S('$x$', '1.0', '10.0', ", 'tick_side': 'left', 'scale_type': 'log smart'", "'function': lambda u: np.log10(u)")}`, `'f2_params': ${S('$x$', '1.0', '10.0')}`, "'isopleth_values': [[3.0, 'x']]"]),
  type_7: B('type_7', ["'width_1': 10.0", "'angle_u': 45.0", "'angle_v': 45.0", `'f1_params': ${S('$R_1$', '1.0', '10.0', ", 'tick_side': 'right'")}`, `'f2_params': ${S('$R_2$', '1.0', '10.0', ", 'tick_side': 'left'")}`, `'f3_params': ${S('$R$', '1.0', '5.0')}`, "'isopleth_values': [[6.0, 3.0, 'x']]"]),
  type_8: B('type_8', ["'length': 10.0", `'f_params': ${S('$x$', '1.0', '100.0', ", 'scale_type': 'log smart'", "'function': lambda u: np.log10(u)")}`, "'isopleth_values': [[20.0]]"]),
  type_9: B('type_9', [...wh, `'f1_params': ${S('$a$', '1.0', '10.0', '', "'f': lambda u: 0.0, 'g': lambda u: u, 'h': lambda u: 1.0")}`, `'f2_params': ${S('$b$', '1.0', '10.0', ", 'scale_type': 'log smart'", "'f': lambda u: 1.0 / (u + 1.0), 'g': lambda u: 0.0, 'h': lambda u: 1.0")}`, `'f3_params': ${S('$ab$', '1.0', '20.0', '', "'f': lambda u: 1.0, 'g': lambda u: -u, 'h': lambda u: 1.0")}`, "'isopleth_values': [[4.0, 'x', 8.0]]"]),
  type_10: B('type_10', [...wh, `'f1_params': ${S('$c$', '-10.0', '10.0')}`, `'f2_params': ${S('$b$', '-10.0', '10.0', ", 'tick_side': 'left'")}`, `'f3_params': ${S('$x$', '0.3', '4.0', ", 'scale_type': 'linear smart'", "'function_3': lambda u: u, 'function_4': lambda u: u * u")}`, "'isopleth_values': [[-6.0, 1.0, 'x']]"]),
};
export const NEW_SCALE = S('$u$', '0.0', '10.0');
export const blankScript = (type, title = '') => `import numpy as np
import pyx
from pynomo.nomographer import Nomographer

block_1 = ${NEW_BLOCK[type]}

main_params = {
    'filename': 'nomogram.pdf',
    'paper_width': 12.0,
    'paper_height': 16.0,
    'block_params': [block_1],
    'transformations': [('rotate', 0.01), ('scale paper',)],
    'title_str': '${title}',
    'title_y': 18.0,
}

Nomographer(main_params)
`;
