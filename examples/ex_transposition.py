"""
    ex_transposition.py

    Music transposition on two piano keyboards: which note sounds when a
    transposing instrument plays a written note, or where does a tune go when it
    is moved by an interval?

    sounding note = written note + interval, counted in semitones

    A line from the key of the written note to the interval or instrument
    crosses the middle keyboard at the sounding note.

    Notes are numbered as in MIDI, where middle C (C4) is 60.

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


D_WRITTEN, D_INTERVAL = 0.72, 0.68  # cm per semitone
X_WRITTEN, X_INTERVAL = 0.0, 17.0
D_SOUND = D_WRITTEN * D_INTERVAL / (D_WRITTEN + D_INTERVAL)
X_SOUND = X_WRITTEN + (X_INTERVAL - X_WRITTEN) * D_WRITTEN / (D_WRITTEN + D_INTERVAL)

blue = pyx.color.rgb(0.12, 0.25, 0.55)
red = pyx.color.rgb(0.72, 0.10, 0.12)
white = pyx.color.rgb.white

SHARP = {1: 'C', 3: 'D', 6: 'F', 8: 'G', 10: 'A'}  # the black keys
NATURAL = {0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B'}


def written_y(n):
    return D_WRITTEN * (n - 60)


def interval_y(i):
    return D_INTERVAL * (i + 1)


def sound_y(n):
    return D_SOUND * (n - 59)


INTERVALS = {
    12: ('octave', 'piccolo, descant recorder'), 11: ('major seventh', ''), 10: ('minor seventh', ''),
    9: ('major sixth', ''), 8: ('minor sixth', ''), 7: ('fifth', 'guitar with capo at 7'), 6: ('tritone', 'the devil himself'),
    5: ('fourth', 'guitar with capo at 5'), 4: ('major third', ''), 3: ('minor third', r'E$\flat$ clarinet'),
    2: ('major second', ''), 1: ('minor second', 'the last chorus of a pop song'), 0: ('unison', 'piano, flute, violin'),
    -1: ('minor second', 'a cheap tape recorder'), -2: ('major second', r'B$\flat$ clarinet, trumpet, soprano sax'),
    -3: ('minor third', 'A clarinet'), -4: ('major third', ''), -5: ('fourth', 'alto flute'), -6: ('tritone', 'still the devil'),
    -7: ('fifth', 'horn in F, English horn'), -8: ('minor sixth', ''), -9: ('major sixth', 'alto sax'),
    -10: ('minor seventh', ''), -11: ('major seventh', ''), -12: ('octave', 'guitar, double bass'),
    -13: ('minor ninth', ''), -14: ('major ninth', 'tenor sax')}

written = scale('Written (MIDI)', 48.0, 72.0, lambda n: X_WRITTEN, written_y, 'none',
                ticks(48.0, 72.0, lambda n: X_WRITTEN, written_y, -1, every(48, 72, 1, 0.15), blue))
sounding = scale('Sounds (MIDI)', 34.0, 84.0, lambda n: X_SOUND, sound_y, 'none',
                 ticks(34.0, 84.0, lambda n: X_SOUND, sound_y, -1, every(34, 84, 1, 0.12), red))
interval = scale('Semitones', -14.0, 12.0, lambda i: X_INTERVAL, interval_y, 'none',
                 ticks(-14.0, 12.0, lambda i: X_INTERVAL, interval_y, -1,
                       [(float(i), 0.2, '$%+d$' % i if i else '$0$', 0.6, size.small) for i in INTERVALS], black, along=False))


def keyboard(c, x, y, step, first, last, length, text_size):
    """a keyboard on its side: the keys end at the scale, where all twelve are equally wide"""
    line, rect = pyx.path.line, pyx.path.rect
    bottom, top = y(first) - step / 2.0, y(last) + step / 2.0
    c.fill(rect(x - length, bottom, length, top - bottom), [white])
    for n in range(first, last + 1):
        if n % 12 in SHARP:
            c.stroke(line(x - length, y(n), x, y(n)), [black])
        elif n % 12 in (0, 5) and n > first:
            c.stroke(line(x - length, y(n) - step / 2.0, x, y(n) - step / 2.0), [black])
    for n in range(first, last + 1):
        if n % 12 in SHARP:
            c.fill(rect(x - 0.62 * length, y(n) - step / 2.0, 0.62 * length, step), [black])
    c.stroke(rect(x - length, bottom, length, top - bottom), [black, pyx.style.linewidth.thick])
    for n in range(first, last + 1):
        pitch, octave = n % 12, n // 12 - 1
        if pitch in NATURAL:
            # the middle of the wide front of a white key
            low = y(n) - step / 2.0 if pitch in (0, 5) else y(n) - step
            high = y(n) + step / 2.0 if pitch in (4, 11) else y(n) + step
            low, high = max(low, bottom), min(high, top)
            name = NATURAL[pitch] + ('$_{%d}$' % octave if pitch == 0 else '')
            write(c, x - 0.81 * length, (low + high) / 2.0, name, text_size)
        elif text_size is not size.footnotesize:
            write(c, x - 0.31 * length, y(n), r'%s$\sharp$' % SHARP[pitch], size.footnotesize, white)


def background(c):
    keyboard(c, X_WRITTEN, written_y, D_WRITTEN, 48, 72, 3.6, size.normalsize)
    keyboard(c, X_SOUND, sound_y, D_SOUND, 34, 84, 2.6, size.footnotesize)


def foreground(c):
    top = 9.75
    write(c, 9.5, 11.2, 'The Transposer', size.Huge)
    write(c, X_WRITTEN - 1.8, top, 'Written note', size.large, blue)
    write(c, X_SOUND - 1.3, top, 'Sounding note', size.large, red)
    write(c, X_INTERVAL + 2.0, top, 'Transpose by', size.large)
    left = pyx.text.halign.left
    for i in INTERVALS:
        name, player = INTERVALS[i]
        write(c, X_INTERVAL + 1.15, interval_y(i), name, size.small, black, left)
        write(c, X_INTERVAL + 4.2, interval_y(i), player, size.small, blue, left)
    write(c, 9.5, -10.2, r'An alto sax (major sixth down) that reads C$_4$ sounds E$\flat_3$, the same key as D$\sharp_3$.',
          size.normalsize)


transpose = {
    'block_type': 'type_9',
    'f1_params': written,
    'f2_params': sounding,
    'f3_params': interval,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[60.0, 'x', -9.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_transposition.pdf',
    'paper_width': 20.0,
    'paper_height': 18.0,
    'block_params': [transpose],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
