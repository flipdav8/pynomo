"""
    ex_bike_gears.py

    Bicycle gears on a wheel: how fast you ride in a gear.

    metres per turn of the pedals = wheel circumference * chainring / cog
    speed (km/h) = metres per turn * cadence (rpm) * 60 / 1000

    A line from the chainring to the cog (both inside the rim) crosses the axle line
    at the metres per turn. A line from the cadence (outside, top) through that
    point ends at the speed (outside, on the road). It also works the other way round.

    How it works:
        A chord of the unit circle from (-cos a, -sin a) to (cos b, sin b) meets
        the horizontal diameter at x = (1 - L) / (1 + L), L = tan(b/2) / tan(a/2).
        Both lines share the diameter, first as chainring / cog and then as
        speed / cadence.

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


WIDTHS = {' ': 0.333, "'": 0.278, '(': 0.389, ')': 0.389, ',': 0.278, '-': 0.333, '.': 0.278, '?': 0.472,
          'A': 0.667, 'B': 0.667, 'D': 0.722, 'M': 0.875, 'P': 0.639, 'S': 0.556, 'W': 0.944, 'a': 0.481,
          'b': 0.517, 'c': 0.444, 'd': 0.517, 'e': 0.444, 'f': 0.306, 'g': 0.5, 'h': 0.517, 'i': 0.239,
          'k': 0.489, 'l': 0.239, 'm': 0.794, 'n': 0.517, 'o': 0.5, 'p': 0.517, 'r': 0.342, 's': 0.383,
          't': 0.361, 'u': 0.517, 'v': 0.461, 'w': 0.683, 'x': 0.461, 'y': 0.461, 'z': 0.435}
# widths of the sans serif letters, in ems; digits have the default 0.5


def curve_text(c, text, degrees, radius, points, text_size, color):
    """writes text along a circle around (0, 0), centred at an angle"""
    em = points * 2.54 / 72.27
    top = math.sin(math.radians(degrees)) > 0
    forward = -1.0 if top else 1.0  # letters go clockwise at the top
    widths = [WIDTHS.get(s, 0.5) * em for s in text]
    t = math.radians(degrees) - forward * sum(widths) / 2.0 / radius
    base = radius - forward * -0.25 * em  # the base line is a little below the middle of the letters
    for s, w in zip(text, widths):
        t += forward * w / 2.0 / radius
        if s != ' ':
            c.text(base * math.cos(t), base * math.sin(t), r'\textsf{%s}' % s,
                   [center, text_size, pyx.trafo.rotate(math.degrees(t) + forward * 90.0), color])
        t += forward * w / 2.0 / radius


R = 9.0  # radius of the rim in cm
WHEEL = math.pi * (0.622 + 2 * 0.025)  # circumference of a 700 x 25C wheel in m
MIDDLE_RING, MIDDLE_COG = 36.0, 22.0  # these are at the bottom and at the top
MIDDLE_TURN = WHEEL * MIDDLE_RING / MIDDLE_COG  # at the axle
MIDDLE_CADENCE = 75.0
MIDDLE_SPEED = MIDDLE_TURN * MIDDLE_CADENCE * 0.06

ink = pyx.color.gray(0.15)
blue = pyx.color.rgb(0.06, 0.30, 0.60)
green = pyx.color.rgb(0.0, 0.42, 0.25)
red = pyx.color.rgb(0.78, 0.10, 0.08)
grey_blue = pyx.color.rgb(0.35, 0.42, 0.50)


def lower(middle_value):
    """points of the lower half of the rim"""
    return (lambda u: -R * math.cos(2.0 * math.atan(u / middle_value)),
            lambda u: -R * math.sin(2.0 * math.atan(u / middle_value)))


def upper(middle_value):
    """points of the upper half of the rim"""
    return (lambda u: R * math.cos(2.0 * math.atan(u / middle_value)),
            lambda u: R * math.sin(2.0 * math.atan(u / middle_value)))


def turn_x(m):
    return R * (m - MIDDLE_TURN) / (m + MIDDLE_TURN)


def turn_y(m):
    return 0.0


def turn(title, parts=()):
    return scale(title, 0.8, 14.0, turn_x, turn_y, 'turn', parts)


INCHES = math.pi * 0.0254  # metres per turn of one gear inch
turn_parts = (ticks(1.0, 12.0, turn_x, turn_y, 1,
                    every(1, 8, 1, 0.35, True, 0.65) + every(10, 12, 2, 0.35, True, 0.65) + every(9, 11, 2, 0.25)
                    + every(1.5, 7.5, 1, 0.25) + every(1.1, 4.9, 0.1, 0.13) + every(5.2, 7.8, 0.2, 0.13), ink)
              + ticks(1.0, 12.0, turn_x, turn_y, -1,
                      [(g * INCHES, 0.3, '%d' % g, 0.58, size.footnotesize) for g in (20, 30, 40, 50, 60, 70, 80, 100, 120, 140)]
                      + every(15, 95, 10, 0.17, unit=INCHES), grey_blue))
ring_x, ring_y = lower(MIDDLE_RING)
ring = scale('Chainring teeth', 22.0, 60.0, ring_x, ring_y, 'none',
             ticks(22.0, 60.0, ring_x, ring_y, 1,
                   [(float(t), 0.4, '%d' % t, 0.72, size.small) for t in (22, 26, 30, 34, 36, 39, 42, 46, 50, 53, 56, 60)]
                   + every(22, 60, 1, 0.2), blue))
cog_x, cog_y = upper(MIDDLE_COG)
cog = scale('Cog teeth', 10.0, 52.0, cog_x, cog_y, 'none',
            ticks(10.0, 52.0, cog_x, cog_y, 1,
                  [(float(t), 0.4, '%d' % t, 0.72, size.small) for t in (10, 11, 12, 13, 14, 15, 17, 19, 21, 23, 25, 28, 32, 36, 42, 46, 52)]
                  + every(10, 52, 1, 0.2), blue))
speed_x, speed_y = lower(MIDDLE_SPEED)
speed = scale('Speed (km/h)', 5.0, 70.0, speed_x, speed_y, 'none',
              ticks(5.0, 70.0, speed_x, speed_y, -1,
                    every(5, 40, 5, 0.4, True, 0.75, size.normalsize) + every(50, 70, 10, 0.4, True, 0.75, size.normalsize)
                    + every(5, 40, 1, 0.2) + every(45, 65, 5, 0.2), red))
cadence_x, cadence_y = upper(MIDDLE_CADENCE)
cadence = scale('Cadence (rpm)', 40.0, 130.0, cadence_x, cadence_y, 'none',
                ticks(40.0, 130.0, cadence_x, cadence_y, -1,
                      every(40, 130, 10, 0.4, True, 0.75, size.normalsize) + every(42, 128, 2, 0.2), green))


def background(c):
    circle, line = pyx.path.circle, pyx.path.line
    pale = pyx.color.gray(0.82)
    c.fill(circle(0, 0, R + 2.1), [pyx.color.gray(0.22)])  # tyre
    c.fill(circle(0, 0, R + 1.3), [pyx.color.gray(0.97)])
    c.fill(circle(0, 0, R), [pyx.color.rgb.white])
    for i in range(16):  # crossed spokes
        for s in (1, -1):
            t = math.radians(22.5 * i + 11.25)
            h = t + s * 1.25
            c.stroke(line(0.9 * math.cos(h), 0.9 * math.sin(h), R * math.cos(t + 0.04 * s), R * math.sin(t + 0.04 * s)), [pale])
    teeth = []  # a cog around the axle
    for i in range(18):
        for r, d in ((2.0, -7.0), (2.35, -2.5), (2.35, 2.5), (2.0, 7.0)):
            t = math.radians(20.0 * i + d)
            teeth.append((r * math.cos(t), r * math.sin(t)))
    c.fill(curve(teeth), [pyx.color.gray(0.93)])
    c.stroke(curve(teeth), [pale])
    c.stroke(circle(0, 0, 0.9), [pale])


def foreground(c):
    write(c, 0, R + 4.1, 'Gear Wheel', size.Huge, ink)
    curve_text(c, 'Cadence (turns per minute)', 90, R + 2.6, 12, size.large, green)
    curve_text(c, 'Speed (km per hour)', 270, R + 2.6, 12, size.large, red)
    curve_text(c, 'Teeth on the cog', 90, R - 1.4, 12, size.large, blue)
    curve_text(c, 'Teeth on the chainring', 270, R - 1.4, 12, size.large, blue)
    write(c, 0, 1.35, 'Metres per turn of the pedals', size.normalsize, ink)
    write(c, 0, -1.2, 'gear inches', size.footnotesize, grey_blue)
    write(c, 0, -R - 3.9, '1. Chainring to cog. 2. Cadence through the same point to the speed.', size.normalsize, ink)
    write(c, 0, -R - 4.5, '50 and 17 teeth at 90 turns per minute: 33.5 km per hour (700 x 25C wheel)', size.small, ink)


gear = {
    'block_type': 'type_9',
    'f1_params': ring,
    'f2_params': turn('Metres per turn', turn_parts),
    'f3_params': cog,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[50.0, 'x', 17.0]],
}
ride = {
    'block_type': 'type_9',
    'f1_params': speed,
    'f2_params': turn(''),
    'f3_params': cadence,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [['x', 'x', 90.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_bike_gears.pdf',
    'paper_width': 18.0,
    'paper_height': 18.0,
    'block_params': [gear, ride],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
