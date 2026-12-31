"""Types 2, 4 and 7, tied together, with different float axis, padding and angles."""
import sys
sys.path.insert(0, "..")
from pynomo.nomographer import Nomographer

n1 = {'u_min': 1.0, 'u_max': 6.0, 'function': lambda u: u, 'title': 'p', 'tick_levels': 3, 'tick_text_levels': 1, 'tag': 'P'}
n2 = {'u_min': 0.2, 'u_max': 3.0, 'function': lambda u: u, 'title': 'q', 'tick_levels': 3, 'tick_text_levels': 2, 'scale_type': 'log'}
n3 = {'u_min': 0.0, 'u_max': 10.0, 'function': lambda u: u, 'title': 'r', 'tick_levels': 3, 'tick_text_levels': 1}
r = [{'u_min': 1.0, 'u_max': 6.0, 'function': lambda u: u, 'title': '', 'tick_levels': 0, 'tick_text_levels': 0, 'tag': 'P'},
     {'u_min': 2.0, 'u_max': 8.0, 'function': lambda u: u, 'title': 'y', 'tick_levels': 2, 'tick_text_levels': 1},
     {'u_min': 1.0, 'u_max': 5.0, 'function': lambda u: u, 'title': 'z', 'tick_levels': 2, 'tick_text_levels': 1},
     {'u_min': 1.0, 'u_max': 7.0, 'function': lambda u: u, 'title': 'w', 'tick_levels': 2, 'tick_text_levels': 1}]
Nomographer({
    'filename': 'extra_ratio.pdf', 'paper_height': 20.0, 'paper_width': 20.0,
    'block_params': [{'block_type': 'type_2', 'width': 9.0, 'height': 8.0, 'f1_params': n1, 'f2_params': n2, 'f3_params': n3, 'isopleth_values': [[2.0, 1.0, 'x']]},
                     {'block_type': 'type_4', 'width': 9.0, 'height': 8.0, 'f1_params': r[0], 'f2_params': r[1], 'f3_params': r[2], 'f4_params': r[3], 'padding': 0.8,
                      'float_axis': 'F3 or F4', 'mirror_x': True, 'isopleth_values': [['x', 5.0, 2.0, 'x']]}],
    'transformations': [('rotate', 0.01), ('scale paper',)],
})
