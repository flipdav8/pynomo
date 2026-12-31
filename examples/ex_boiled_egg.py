"""
    ex_boiled_egg.py

    The perfect egg: boiling time from the size of the egg and how firm you like the yolk.

    Formula of Charles D. H. Williams, University of Exeter:
        time = M^(2/3) c rho^(1/3) / (K pi^2 (4 pi / 3)^(2/3))
               * ln(0.76 (T_egg - T_water) / (T_yolk - T_water))
        c = 3.7 J/(g K), rho = 1.038 g/cm3, K = 0.0054 W/(cm K)

    A line from the mass (bottom of the shell) to the temperature of the yolk (top of the shell)
    crosses the yolk at the time in minutes. The egg goes into boiling water
    (100 degrees, at sea level) from the fridge (4 degrees) or the kitchen (21 degrees).

    How it works:
        A chord of the unit circle from (-cos a, -sin a) to (cos b, sin b) meets
        the horizontal diameter at x = (1 - L) / (1 + L), L = tan(b/2) / tan(a/2).
        Stretching the circle to an ellipse does not move that point.

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program.  If not, see <http://www.gnu.org/licenses/>.
"""
import sys
import math

import pyx

sys.path.insert(0, "..")
from pynomo.nomographer import Nomographer

black = pyx.color.rgb.black
size = pyx.text.size
middle = pyx.text.valign.middle
center = pyx.text.halign.center
unseen = pyx.color.transparency(1)  # scale titles name the values in the web app; the visible ones are drawn below


# ---------- scales ----------
def scale(title, u_min, u_max, f, g, tag='none', parts=()):
    """a scale through the points f, g in cm, and the pieces that are drawn"""
    return {'title': title, 'u_min': u_min, 'u_max': u_max, 'f': f, 'g': g, 'h': lambda u: 1.0, 'tag': tag,
            'scale_type': 'manual point', 'manual_axis_data': {}, 'grid': False,
            'title_color': unseen, 'extra_params': list(parts)}


def ticks(u_min, u_max, f, g, side, marks, color=black, along=True, align=center):
    """
    pieces of a scale with ticks to the left (side 1) or right (side -1) of the way the scale runs.
    marks: (value, tick length, label, label distance, label size); the first mark at a value counts
    along: labels run along the scale and never stand on their head, otherwise they point away from it
    """
    du = (u_max - u_min) * 1e-6
    rises = g(u_min + du) - g(u_min) > 0
    pieces, done = {}, []
    for u, length, label, distance, text_size in marks:
        if '%.6g' % u in done:
            continue
        done.append('%.6g' % u)
        dx, dy = f(u + du) - f(u), g(u + du) - g(u)
        turn = 0.0
        if along and dy != 0:
            turn = 90.0 if dx / dy > 0 else -90.0
        pieces.setdefault(turn, {})[u] = [label, {'manual_relative_line': [(0.0, length)],
                                                  'manual_relative_text_pos': (0.0, distance),
                                                  'manual_text_align': [middle, align, text_size]}]
    return [{'u_min': u_min, 'u_max': u_max, 'scale_type': 'manual line',
             'tick_side': 'left' if rises == (side > 0) else 'right', 'extra_angle': turn,
             'manual_axis_data': data, 'axis_color': color, 'text_color': color,
             'linewidth_main': pyx.style.linewidth.thick} for turn, data in pieces.items()]


def every(first, last, step, length, labelled=False, distance=0.0, text_size=size.small, unit=1.0, form='%g'):
    """evenly spaced marks; unit converts the label's unit to the unit of the scale"""
    n = int(round((last - first) / float(step)))
    values = [first + i * step for i in range(n + 1)]
    return [(v * unit, length, form % v if labelled else '', distance, text_size) for v in values]


# ---------- drawing ----------
def write(c, x, y, text, text_size=size.normalsize, color=black, align=center, angle=0.0):
    c.text(x, y, r'\textsf{%s}' % text, [middle, align, text_size, pyx.trafo.rotate(angle), color])


def curve(points):
    """a closed outline through points"""
    path = pyx.path
    return path.path(path.moveto(*points[0]), *([path.lineto(*p) for p in points[1:]] + [path.closepath()]))


WIDTH, HEIGHT = 7.0, 9.0  # half the width and height of the egg in cm
POWER = 2.0  # of the values that are multiplied
FRIDGE, KITCHEN, WATER = 4.0, 21.0, 100.0
MIDDLE_MASS = 57.0  # at the bottom
MIDDLE_LOG = 0.85  # of the logarithm in the formula, at the top
# minutes for one gram^(2/3)
MINUTES = 3.7 * 1.038 ** (1 / 3.0) / (0.0054 * math.pi ** 2 * (4 * math.pi / 3) ** (2 / 3.0)) / 60.0
MIDDLE_TIME = MINUTES * MIDDLE_MASS ** (2 / 3.0) * MIDDLE_LOG

ink = pyx.color.rgb(0.30, 0.18, 0.05)
blue = pyx.color.rgb(0.08, 0.32, 0.62)
red = pyx.color.rgb(0.75, 0.20, 0.05)


def mass_angle(m):
    return 2.0 * math.atan((m / MIDDLE_MASS) ** (POWER * 2 / 3.0))


def mass_x(m):
    return -WIDTH * math.cos(mass_angle(m))


def mass_y(m):
    return -HEIGHT * math.sin(mass_angle(m))


def yolk(start):
    """points of the yolk temperatures for the temperature of the raw egg"""

    def angle(t):
        return 2.0 * math.atan((MIDDLE_LOG / math.log(0.76 * (start - WATER) / (t - WATER))) ** POWER)

    return (lambda t: WIDTH * math.cos(angle(t))), (lambda t: HEIGHT * math.sin(angle(t)))


def time_x(t):
    r = (t / MIDDLE_TIME) ** POWER
    return WIDTH * (r - 1.0) / (r + 1.0)


def time_y(t):
    return 0.0


def mass(parts=()):
    return scale('Egg (g)', 40.0, 80.0, mass_x, mass_y, 'mass', parts)


def time(title, tag, parts=()):
    return scale(title, 0.8, 20.0, time_x, time_y, tag, parts)


mass_parts = ticks(40.0, 80.0, mass_x, mass_y, -1,
                   every(40, 80, 10, 0.4, True, 0.72, size.normalsize) + every(45, 75, 10, 0.3) + every(41, 79, 1, 0.18), ink)
time_parts = ticks(2.0, 13.0, time_x, time_y, 1,
                   every(2, 10, 1, 0.4, True, 0.75, size.normalsize) + every(12, 12, 1, 0.4, True, 0.75, size.normalsize)
                   + every(11, 13, 2, 0.4) + every(2.5, 12.5, 1, 0.27) + every(2.25, 8.75, 0.25, 0.15), ink)


def firmness(start, side, color):
    x, y = yolk(start)
    return x, y, ticks(62.0, 86.0, x, y, side,
                       every(62, 74, 2, 0.35, True, 0.68) + every(78, 86, 4, 0.35, True, 0.68) + every(63, 85, 1, 0.18), color)


fridge_x, fridge_y, fridge_parts = firmness(FRIDGE, 1, blue)
fridge = scale('Yolk, fridge egg', 62.0, 86.0, fridge_x, fridge_y, 'none', fridge_parts)
kitchen_x, kitchen_y, kitchen_parts = firmness(KITCHEN, -1, red)
kitchen = scale('Yolk, warm egg', 62.0, 86.0, kitchen_x, kitchen_y, 'none', kitchen_parts)


def oval(width, height, x=0.0, y=0.0):
    return curve([(x + width * math.cos(math.radians(3 * i)), y + height * math.sin(math.radians(3 * i))) for i in range(120)])


def background(c):
    c.fill(oval(WIDTH + 0.25, HEIGHT + 0.25), [pyx.color.rgb(0.93, 0.78, 0.62)])  # shell
    c.fill(oval(WIDTH, HEIGHT), [pyx.color.rgb(1.0, 0.995, 0.97)])
    c.fill(pyx.path.circle(0, 0, 4.3), [pyx.color.rgb(1.0, 0.85, 0.35)])
    c.fill(pyx.path.circle(0, 0, 2.6), [pyx.color.rgb(1.0, 0.76, 0.22)])
    c.fill(oval(0.8, 0.45, -2.1, 2.7), [pyx.color.rgb(1.0, 0.95, 0.75)])


def foreground(c):
    write(c, 0, HEIGHT + 3.6, 'The Perfect Egg', size.Huge, ink)
    write(c, 0, HEIGHT + 2.5, r'Yolk temperature ($^\circ$C)', size.large, ink)
    write(c, 0, HEIGHT + 1.7, 'outside: straight from the fridge', size.normalsize, blue)
    write(c, 0, HEIGHT - 1.7, 'inside: from the kitchen', size.normalsize, red)
    write(c, 0, 1.5, 'Minutes in boiling water', size.large, ink)
    write(c, 0, -HEIGHT - 1.45, 'Weight of the egg (g)', size.large, ink)
    for i, (t, text) in enumerate((('62', 'runny'), ('66', 'soft'), ('70', 'waxy, just set'), ('80', 'firm'))):
        write(c, 8.7, 2.2 - 0.62 * i, r'%s$^\circ$ %s' % (t, text), size.normalsize, ink, pyx.text.halign.left)
    write(c, 0, -HEIGHT - 2.4, 'A 57 g egg from the fridge with a runny yolk at 63 degrees takes 4.5 minutes.', size.normalsize, ink)
    write(c, 0, -HEIGHT - 3.0, 'Cool it at once, or it keeps cooking.', size.small, ink)


from_fridge = {
    'block_type': 'type_9',
    'f1_params': mass(mass_parts),
    'f2_params': time('Minutes, fridge', 'cold', time_parts),
    'f3_params': fridge,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[57.0, 'x', 63.0]],
}
from_kitchen = {
    'block_type': 'type_9',
    'f1_params': mass(),
    'f2_params': time('Minutes, warm', 'warm'),
    'f3_params': kitchen,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [['x', 'x', 63.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_boiled_egg.pdf',
    'paper_width': 14.0,
    'paper_height': 18.0,
    'block_params': [from_fridge, from_kitchen],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Blue', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
