"""
    ex_ohms_law.py

    Ohm's law on a lightning bolt.

    volts = amps * ohms

    A line from the volts (top) to the amps (bottom) crosses the slanted
    stroke of the bolt at the resistance in ohms.

    How it works:
        A Z chart: two scales in opposite directions, joined by a line through their
        zeros. A line crosses it at a point that only depends on volts / amps.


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


VOLTS, AMPS = 240.0, 12.0  # at the ends of the scales
LONG = 15.0  # length of the scales in cm
TOP, BOTTOM = (6.2, 9.0), (-6.2, -9.0)  # the zeros of the volts and of the amps
RISE = 0.10  # the scales go up a little to the right

ink = pyx.color.rgb(0.16, 0.14, 0.28)
blue = pyx.color.rgb(0.05, 0.28, 0.62)
red = pyx.color.rgb(0.72, 0.08, 0.16)


def volts_x(v):
    return TOP[0] - LONG * v / VOLTS


def volts_y(v):
    return TOP[1] - RISE * LONG * v / VOLTS


def amps_x(a):
    return BOTTOM[0] + LONG * a / AMPS


def amps_y(a):
    return BOTTOM[1] + RISE * LONG * a / AMPS


def stroke_part(r):
    """how far down the slanted stroke"""
    return r / (r + VOLTS / AMPS)


def ohms_x(r):
    return TOP[0] + (BOTTOM[0] - TOP[0]) * stroke_part(r)


def ohms_y(r):
    return TOP[1] + (BOTTOM[1] - TOP[1]) * stroke_part(r)


volts = scale('Volts', 0.0, VOLTS, volts_x, volts_y, 'none',
              ticks(0.0, VOLTS, volts_x, volts_y, -1,
                    every(20, 240, 20, 0.4, True, 0.75, size.normalsize) + every(10, 230, 20, 0.28) + every(2, 238, 2, 0.15), blue))
amps = scale('Amps', 0.0, AMPS, amps_x, amps_y, 'none',
             ticks(0.0, AMPS, amps_x, amps_y, -1,
                   every(1, 12, 1, 0.4, True, 0.75, size.normalsize) + every(0.5, 11.5, 1, 0.28) + every(0.1, 11.9, 0.1, 0.15), red))
ohms = scale('Ohms', 1.0, 200.0, ohms_x, ohms_y, 'none',
             ticks(1.0, 200.0, ohms_x, ohms_y, 1,
                   [(float(r), 0.4, '%d' % r, 0.75, size.normalsize) for r in (2, 5, 10, 15, 20, 30, 40, 50, 70, 100, 200)]
                   + every(1, 20, 1, 0.25) + every(22, 48, 2, 0.2) + every(55, 95, 5, 0.2) + every(120, 180, 20, 0.2), ink))


def background(c):
    corners = [(7.6, 11.4), (-9.9, 9.65), (-10.7, 5.0), (0.2, 6.1), (-8.6, -11.4), (9.9, -9.65), (10.7, -5.0), (-0.2, -6.1)]
    glow = pyx.color.rgb(1.0, 0.95, 0.72)
    c.stroke(curve(corners), [glow, pyx.style.linewidth(1.1), pyx.style.linejoin.round])
    c.fill(curve(corners), [pyx.color.rgb(1.0, 0.86, 0.30)])
    c.stroke(curve(corners), [pyx.color.rgb(0.93, 0.62, 0.05), pyx.style.linewidth.THIck, pyx.style.linejoin.round])


def foreground(c):
    tilt = math.degrees(math.atan(RISE))
    write(c, 0, 13.6, "Ohm's Bolt", size.Huge, ink)
    write(c, -2.0, 9.75, 'Volts', size.Large, blue, angle=tilt)
    write(c, 2.0, -9.75, 'Amps', size.Large, red, angle=tilt)
    write(c, -3.4, -3.0, 'Ohms', size.Large, ink, angle=math.degrees(math.atan2(TOP[1], TOP[0])))
    write(c, 0, -12.9, 'A heater that draws 10 amps from a 230 volt socket has a resistance of 23 ohms.', size.normalsize, ink)
    write(c, 0, -13.5, 'Volts = amps x ohms. Join any two to find the third.', size.normalsize, ink)


law = {
    'block_type': 'type_9',
    'f1_params': volts,
    'f2_params': ohms,
    'f3_params': amps,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[230.0, 'x', 10.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_ohms_law.pdf',
    'paper_width': 20.0,
    'paper_height': 24.0,
    'block_params': [law],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
