"""Helper grid, guide lines, pre and post functions, extra texts, polygon."""
import sys
sys.path.insert(0, "..")
from pynomo.nomographer import Nomographer
import pyx


def before(c):
    c.fill(pyx.path.rect(1, 1, 3, 2), [pyx.color.rgb(0.9, 0.9, 1.0)])


def after(c):
    c.stroke(pyx.path.circle(5, 5, 2), [pyx.style.linewidth.thick, pyx.style.linestyle.dotted, pyx.color.rgb.red])
    c.text(5, 5, r"done", [pyx.text.halign.center, pyx.trafo.rotate(30)])


p1 = {'u_min': 1.0, 'u_max': 10.0, 'function': lambda u: u ** 2, 'title': '$a$', 'tick_levels': 3, 'tick_text_levels': 2}
p2 = {'u_min': 0.0, 'u_max': 10.0, 'function': lambda u: u * 3.0, 'title': '$b$', 'tick_levels': 3, 'tick_text_levels': 2,
      'tick_side': 'left', 'title_draw_center': True}
p3 = {'u_min': 1.0, 'u_max': 130.0, 'function': lambda u: -u, 'title': '$c$', 'tick_levels': 3, 'tick_text_levels': 1,
      'extra_params': [{'u_min': 60.0, 'u_max': 130.0, 'tick_side': 'left', 'tick_levels': 2, 'tick_text_levels': 1}]}
Nomographer({
    'filename': 'extra_layout.pdf', 'paper_height': 18.0, 'paper_width': 14.0,
    'block_params': [{'block_type': 'type_1', 'width': 10.0, 'height': 12.0, 'f1_params': p1, 'f2_params': p2, 'f3_params': p3,
                      'proportion': 1.3, 'isopleth_values': [[5.0, 4.0, 'x'], [8, 'x', 90.0]]}],
    'transformations': [('rotate', 5.0), ('polygon',), ('scale paper',)],
    'make_grid': True, 'pre_func': before, 'post_func': after, 'draw_lines': True,
    'line_params': [{'coords': [[0, 0, 5, 5], [1, 9, 3, 2]], 'line_style': [pyx.color.cmyk.Green]}],
    'title_str': r'$a^2 + 3b = c$', 'title_x': 4.0, 'title_y': 16.0, 'title_box_width': 6.0, 'title_color': pyx.color.cmyk.Blue,
    'extra_texts': [{'x': 9.0, 'y': 3.0, 'text': 'Note', 'width': 3.0, 'pyx_extra_defs': [pyx.color.rgb.red, pyx.text.size.Huge]}],
    'isopleth_params': [{'color': 'Red', 'linestyle': 'solid', 'linewidth': 'thin', 'circle_size': 0.1}, {'color': 'Blue', 'linestyle': 'dotted'}],
})
