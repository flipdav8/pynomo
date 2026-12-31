"""Four and five scales, reference titles, all smart scale types, mirrored."""
import sys
sys.path.insert(0, "..")
from pynomo.nomographer import Nomographer
import numpy as np
import pyx

s = [{'u_min': 1.0, 'u_max': 30.0, 'function': lambda u: np.log(u), 'title': 'a', 'scale_type': 'log smart', 'tag': 'T'},
     {'u_min': 1.0, 'u_max': 9.0, 'function': lambda u: u / 3.0, 'title': 'b', 'scale_type': 'linear smart', 'tick_side': 'left'},
     {'u_min': -5.0, 'u_max': 5.0, 'function': lambda u: u / 4.0, 'title': 'c', 'scale_type': 'linear smart', 'title_opposite_tick': False},
     {'u_min': 0.1, 'u_max': 200.0, 'function': lambda u: np.log10(u), 'title': 'd', 'scale_type': 'log', 'tick_levels': 3, 'tick_text_levels': 2, 'text_format': r'$%3.1f$'},
     {'u_min': 0.0, 'u_max': 10.0, 'function': lambda u: -u, 'title': 'e', 'title_draw_center': True, 'axis_color': pyx.color.rgb.blue, 'text_color': pyx.color.cmyk.Red, 'full_angle': True, 'extra_angle': 90.0, 'text_horizontal_align_center': True}]
t = [{'u_min': 1.0, 'u_max': 30.0, 'function': lambda u: np.log(u), 'title': '', 'tag': 'T', 'tick_levels': 0, 'tick_text_levels': 0},
     {'u_min': 1.0, 'u_max': 4.0, 'function': lambda u: u, 'title': 'f', 'grid': False, 'scale_type': 'linear', 'grid_length_0': 1.2, 'text_distance_0': 1.4},
     {'u_min': 0.0, 'u_max': 8.0, 'function': lambda u: -u, 'title': 'g', 'scale_type': 'manual point', 'manual_axis_data': {1.0: 'one', 2.0: 'two', 7.0: 'seven'}},
     {'u_min': 0.0, 'u_max': 6.0, 'function': lambda u: u, 'title': 'h', 'tick_levels': 3, 'tick_text_levels': 1}]
Nomographer({
    'filename': 'extra_type3.pdf', 'paper_height': 16.0, 'paper_width': 24.0,
    'block_params': [{'block_type': 'type_3', 'width': 12.0, 'height': 10.0, 'f_params': s, 'reference_titles': ['one', 'two'], 'reference_color': pyx.color.cmyk.Gray,
                      'reference_padding': 0.1, 'isopleth_values': [[3.0, 4.0, 1.0, 10.0, 'x']]},
                     {'block_type': 'type_3', 'width': 6.0, 'height': 10.0, 'f_params': t, 'mirror_x': True, 'isopleth_values': [['x', 2.0, 'x', 1.0]]}],
    'transformations': [('rotate', 0.01), ('scale paper',)],
})
