"""
    ex_stopping_distance.py

    How far does a car travel before it stops?

    distance = speed * 1.5 s + speed^2 / (2 * grip * 9.81)     speed in m/s

    A line from the grip of the road (right) through the speed on the road ends
    at the stopping distance (left). The first part is the way the car goes while the driver
    reacts, the second part is the braking.

    How it works:
        For a given speed the distance grows in a straight line with 1 / grip. So all the
        lines for one speed meet in a point between the two upright scales, and
        these points form the curved road.

    Typical grip: 0.75 dry, 0.5 wet, 0.2 snow, 0.1 ice. A rough guide only.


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


WIDTH = 17.0  # cm between the upright scales
REACTION = 1.5  # seconds
PER_METRE, PER_SLIP = 0.113, 36.0  # cm per metre, cm per 1 / (2 g grip)
TOP = 18.4  # where the grip would be endless

ink = pyx.color.rgb(0.15, 0.16, 0.20)
red = pyx.color.rgb(0.74, 0.08, 0.10)
blue = pyx.color.rgb(0.04, 0.30, 0.58)


def grip_y(grip):
    return TOP - PER_SLIP / (2.0 * 9.81 * grip)


def across(kmh):
    """how far to the right the road is for a speed, from 0 to 1"""
    v = kmh / 3.6
    return v ** 2 * PER_METRE / (PER_SLIP + v ** 2 * PER_METRE)


def speed_x(kmh):
    return WIDTH * across(kmh)


def speed_y(kmh):
    return (1.0 - across(kmh)) * PER_METRE * kmh / 3.6 * REACTION + across(kmh) * TOP


distance = scale('Distance (m)', 0.0, 160.0, lambda d: 0.0, lambda d: PER_METRE * d, 'none',
                 ticks(0.0, 160.0, lambda d: 0.0, lambda d: PER_METRE * d, 1,
                       every(0, 160, 10, 0.4, True, 0.8, size.normalsize) + every(5, 155, 10, 0.28) + every(1, 159, 1, 0.15), red, along=False))
grip = scale('Grip of the road', 0.1, 1.0, lambda m: WIDTH, grip_y, 'none',
             ticks(0.1, 1.0, lambda m: WIDTH, grip_y, -1,
                   [(m, 0.35, '%g' % m, 0.75, size.small) for m in (0.1, 0.12, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.7, 1.0)]
                   + every(0.1, 0.2, 0.01, 0.2) + every(0.22, 0.38, 0.02, 0.2) + every(0.45, 0.95, 0.05, 0.2), blue, along=False))
speed = scale('Speed (km/h)', 10.0, 150.0, speed_x, speed_y, 'none',
              ticks(10.0, 150.0, speed_x, speed_y, 1,
                    every(20, 120, 10, 0.4, True, 0.8, size.normalsize) + every(140, 140, 10, 0.4, True, 0.8, size.normalsize) + every(15, 145, 10, 0.28) + every(12, 148, 2, 0.15), ink)
              + ticks(10.0, 150.0, speed_x, speed_y, -1,
                      [(m * 1.609344, 0.35, '%d' % m, 0.7, size.footnotesize) for m in range(10, 91, 10)]
                      + every(15, 85, 10, 0.2, unit=1.609344), pyx.color.gray(0.38)))


def beside(kmh, d):
    """a point beside the road"""
    dx, dy = speed_x(kmh + 0.01) - speed_x(kmh - 0.01), speed_y(kmh + 0.01) - speed_y(kmh - 0.01)
    n = math.hypot(dx, dy)
    return speed_x(kmh) - d * dy / n, speed_y(kmh) + d * dx / n


def background(c):
    steps = [14.0 + 2.0 * i for i in range(77)]
    c.fill(pyx.path.rect(0, -0.9, WIDTH, 19.6), [pyx.color.rgb(0.90, 0.95, 0.84)])
    road = [beside(v, 1.35) for v in steps] + [beside(v, -1.35) for v in steps[::-1]]
    c.fill(curve(road), [pyx.color.gray(0.86)])
    for side in (1.2, -1.2):
        edge = [beside(v, side) for v in steps]
        c.stroke(pyx.path.path(pyx.path.moveto(*edge[0]), *[pyx.path.lineto(*p) for p in edge[1:]]),
                 [pyx.color.rgb.white, pyx.style.linewidth(0.09)])
    for x, y in ((3.0, 14.6), (4.6, 16.2), (2.2, 11.8), (13.4, 4.4), (11.6, 2.4), (14.4, 7.2)):  # trees
        c.fill(pyx.path.rect(x - 0.1, y - 0.5, 0.2, 0.6), [pyx.color.rgb(0.78, 0.64, 0.48)])
        c.fill(curve([(x - 0.62, y), (x + 0.62, y), (x, y + 1.7)]), [pyx.color.rgb(0.68, 0.83, 0.60)])


def foreground(c):
    write(c, 8.5, 20.9, 'Can You Stop in Time?', size.Huge, ink)
    write(c, 8.5, 19.8, 'Grip of the road through the speed to the stopping distance', size.normalsize, ink)
    write(c, -1.7, 9.0, 'Stopping distance (m)', size.large, red, angle=90.0)
    write(c, 5.6, 11.7, 'km per hour', size.normalsize, ink)
    write(c, 9.5, 8.4, 'miles per hour', size.small, pyx.color.gray(0.38))
    right = pyx.text.halign.right
    for m, text in ((0.1, 'Ice'), (0.2, 'Snow'), (0.5, 'Wet'), (0.75, 'Dry')):
        write(c, WIDTH - 0.3, grip_y(m), text, size.normalsize, blue, right)
    write(c, WIDTH + 1.8, 9.0, 'Grip of the road', size.large, blue, angle=-90.0)
    write(c, 8.5, -1.7, '80 km per hour on a wet road: 84 metres, and 33 of them pass before you brake.', size.normalsize, ink)
    write(c, 8.5, -2.3, 'With 1.5 seconds to react. A rough guide: real tyres, roads and drivers differ.', size.small, ink)


stop = {
    'block_type': 'type_9',
    'f1_params': distance,
    'f2_params': speed,
    'f3_params': grip,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [['x', 80.0, 0.5]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_stopping_distance.pdf',
    'paper_width': 22.0,
    'paper_height': 24.0,
    'block_params': [stop],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
