"""
    ex_day_length.py

    How long is the day? Sunrise to sunset for any date and latitude.

    cos(15 * hours / 2) = -tan(latitude) * tan(declination of the sun)

    A line from the date through the latitude on the horizon ends at the hours of
    daylight. On the equinox the line is the horizon itself: 12 hours everywhere. When the
    line misses the scale on the right, the sun does not set or does not rise that day.

    How it works:
        An N chart, pulled straight until its slanted scale is level: two upright scales
        with their zeros on the horizon.

    The bending of the light in the air is left out. It makes the day some
    minutes longer, more near the poles.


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
DATE_UP, HOURS_UP = 16.0, 7.6  # cm for tan(declination) = 1 and for cos(...) = 1

ink = pyx.color.rgb(0.10, 0.14, 0.32)
sea = pyx.color.rgb(0.0, 0.26, 0.46)
warm = pyx.color.rgb(0.70, 0.24, 0.0)


def date_y(declination):
    return -DATE_UP * math.tan(math.radians(declination))


def hours_y(h):
    return -HOURS_UP * math.cos(math.radians(7.5 * h))


def latitude_x(angle):
    k = DATE_UP / HOURS_UP
    return WIDTH * k / (k + math.tan(math.radians(angle)))


def declination(day):
    """of the sun on a day of the year, in degrees"""
    turn = 2.0 * math.pi / 365.24
    longitude = turn * (day + 10.0) + math.radians(1.914) * math.sin(turn * (day - 2.0))
    return math.degrees(math.asin(-0.39779 * math.cos(longitude)))


MONTHS = (('Jan', 0), ('Feb', 31), ('Mar', 59), ('Apr', 90), ('May', 120), ('Jun', 151),
          ('Jul', 181), ('Aug', 212), ('Sep', 243), ('Oct', 273), ('Nov', 304), ('Dec', 334))
spring, autumn = [], []  # the days get longer, the days get shorter
for month, start in MONTHS:
    for day in (1, 11, 21):
        half = spring if start + day < 173 or start + day > 355 else autumn
        if start + day in (172, 355):  # the ends of the scale
            continue
        near_end = abs(declination(start + day)) > 21.9
        text = '' if near_end else ('1 %s' % month if day == 1 else '%d' % day)
        half.append((declination(start + day), 0.4 if day == 1 else 0.25, text, 0.95 if day == 1 else 0.55,
                     size.small if day == 1 else size.scriptsize))
date = scale('Sun declination', -23.44, 23.44, lambda d: 0.0, date_y, 'none',
             ticks(-23.44, 23.44, lambda d: 0.0, date_y, -1, spring, ink, along=False)
             + ticks(-23.44, 23.44, lambda d: 0.0, date_y, 1, autumn, ink, along=False))
hours = scale('Daylight (hours)', 0.0, 24.0, lambda h: WIDTH, hours_y, 'none',
              ticks(1.0, 23.0, lambda h: WIDTH, hours_y, -1,
                    every(4, 20, 1, 0.4, True, 0.75, size.normalsize) + [(2.0, 0.4, '2', 0.75, size.normalsize), (22.0, 0.4, '22', 0.75, size.normalsize)]
                    + every(1, 23, 1, 0.3) + every(3.5, 20.5, 0.5, 0.25) + every(4 + 1 / 6.0, 20 - 1 / 6.0, 1 / 6.0, 0.13), warm, along=False))
latitude = scale('Latitude', 0.0, 85.0, latitude_x, lambda a: 0.0, 'none',
                 ticks(0.0, 85.0, latitude_x, lambda a: 0.0, 1,
                       every(10, 80, 10, 0.4, True, 0.75, size.normalsize) + every(5, 75, 10, 0.3) + every(1, 80, 1, 0.17), sea))


def background(c):
    rect, circle = pyx.path.rect, pyx.path.circle
    low, high = -8.6, 8.6
    left, right = -2.6, WIDTH + 2.4
    c.fill(rect(left, 0, right - left, high), [pyx.color.rgb(1.0, 0.94, 0.84)])
    x, r = 8.3, 3.4
    for i in range(1, 12):
        t = math.radians(15 * i)
        c.stroke(pyx.path.line(x + 3.9 * math.cos(t), 3.9 * math.sin(t), x + 5.0 * math.cos(t), 5.0 * math.sin(t)),
                 [pyx.color.rgb(1.0, 0.82, 0.45), pyx.style.linewidth.THICK, pyx.style.linecap.round])
    c.fill(circle(x, 0, r), [pyx.color.rgb(1.0, 0.86, 0.45)])
    c.fill(rect(left, low, right - left, -low), [pyx.color.rgb(0.82, 0.91, 0.97)])
    for i, w in enumerate((3.2, 2.7, 2.9, 2.0, 1.3)):  # the sun on the water
        y = -2.5 - 0.75 * i
        c.stroke(pyx.path.line(x - w, y, x + w, y), [pyx.color.rgb(1.0, 0.90, 0.62), pyx.style.linewidth(0.16), pyx.style.linecap.round])


def foreground(c):
    write(c, 8.4, 10.6, 'How Long Is the Day?', size.Huge, ink)
    write(c, 8.4, 9.6, 'Date through latitude to the hours between sunrise and sunset', size.normalsize, ink)
    write(c, 0, 7.6, '21 Dec', size.small, ink)
    write(c, 0, -7.6, '21 Jun', size.small, ink)
    write(c, WIDTH, 8.1, '24 hours', size.small, warm)
    write(c, WIDTH, -8.1, '0 hours', size.small, warm)
    write(c, 8.3, -1.4, 'Latitude north (degrees)', size.large, sea)
    write(c, WIDTH - 0.15, 0.28, 'Equator', size.small, sea, pyx.text.halign.right)
    write(c, 8.4, 7.6, 'Line ends above 24 hours: the sun does not set. Below 0: it does not rise.', size.small, ink)
    write(c, 8.4, -9.4, '1 August at 52 degrees north: about 15 hours and a quarter', size.normalsize, ink)
    write(c, 8.4, -10.0, 'In the south, take the answer away from 24 hours. Air bends the light, which adds some minutes.', size.small, ink)


day = {
    'block_type': 'type_9',
    'f1_params': date,
    'f2_params': latitude,
    'f3_params': hours,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[18.0, 52.0, 'x']],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_day_length.pdf',
    'paper_width': 22.0,
    'paper_height': 21.0,
    'block_params': [day],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
