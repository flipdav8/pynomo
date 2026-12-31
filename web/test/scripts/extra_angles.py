"""Type 7 with uneven angles, type 8 with offsets, type 10."""
import sys
sys.path.insert(0, "..")
from pynomo.nomographer import Nomographer

k = {'u_min': 2.0, 'u_max': 10.0, 'function': lambda u: u, 'title': 'R', 'tick_levels': 3, 'tick_text_levels': 1}
w = {'u_min': 1.0, 'u_max': 6.0, 'function_3': lambda u: u, 'function_4': lambda u: u * u / 4.0, 'title': 'w', 'tick_levels': 2, 'tick_text_levels': 1}
Nomographer({
    'filename': 'extra_angles.pdf', 'paper_height': 14.0, 'paper_width': 20.0,
    'block_params': [{'block_type': 'type_7', 'width_1': 8.0, 'angle_u': 30.0, 'angle_v': 70.0, 'f1_params': dict(k, tag='R'), 'f2_params': dict(k, tick_side='left'),
                      'f3_params': dict(k, u_min=1.5, u_max=5.0), 'isopleth_values': [[4.0, 'x', 2.0]]},
                     {'block_type': 'type_8', 'length': 8.0, 'f_params': {'tag': 'R', 'u_min': 20.0, 'u_max': 100.0, 'function': lambda u: u, 'title': 'ten R', 'align_func': lambda u: u / 10.0,
                                                                         'align_x_offset': -1.5, 'align_y_offset': 0.5, 'tick_levels': 3, 'tick_text_levels': 1}, 'isopleth_values': [['x']]}],
    'transformations': [('rotate', 0.01), ('scale paper',)],
})
