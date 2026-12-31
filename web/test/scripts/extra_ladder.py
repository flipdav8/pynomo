"""Ladders of both kinds, matrix transformation, mirrored blocks."""
import sys
sys.path.insert(0, "..")
from pynomo.nomographer import Nomographer
import math

a = {'u_min': 1.0, 'u_max': 10.0, 'function': lambda u: math.log(u), 'title': 'left', 'tag': 'A', 'tick_side': 'left', 'tick_levels': 3, 'tick_text_levels': 2, 'scale_type': 'log'}
b = dict(a, function=lambda u: u, tag='B', title='right', tick_side='right')
c = {'tag': 'B', 'u_min': 1.0, 'u_max': 10.0, 'function': lambda u: u, 'tick_side': 'left', 'tick_levels': 0, 'tick_text_levels': 0, 'title': ''}
d = dict(c, tag='none', function=lambda u: u ** 2, tick_levels=3, tick_text_levels=2, tick_side='right', title='square')
Nomographer({
    'filename': 'extra_ladder.pdf', 'paper_height': 12.0, 'paper_width': 16.0,
    'block_params': [{'block_type': 'type_6', 'type': 'parallel', 'width': 4.0, 'height': 9.0, 'f1_params': a, 'f2_params': b, 'curve_const': 0.2, 'isopleth_values': [[4.0, 'x']]},
                     {'block_type': 'type_6', 'type': 'orthogonal', 'width': 6.0, 'height': 9.0, 'f1_params': c, 'f2_params': d, 'x_empty': 0.1, 'y_empty': 0.1, 'isopleth_values': [['x', 'x']]}],
    'transformations': [('matrix', ((1.0, 0.2, 0.0), (0.1, 1.0, 0.0), (0.0, 0.01, 1.0))), ('scale paper',)],
    'title_str': 'Ladders',
})
