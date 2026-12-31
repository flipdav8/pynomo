// The example scripts that come with pynomo, straight from ../../examples.
const code = import.meta.glob(['../../examples/*.py', '!../../examples/GENERATE_ALL.py'], { query: '?raw', import: 'default', eager: true });
const thumbs = import.meta.glob('./thumbs/*.png', { query: '?inline', import: 'default', eager: true });

const LIST = [
  ['ex_BMI', 'Body mass index', 'Weight and height in two units each'],
  ['ex_bayes_circular', 'Bayes theorem on a circle', 'Posttest probability from sensitivity and specificity'],
  ['ex_blood_alcohol', 'The Drunk-o-gram', 'Blood alcohol in a beer goblet'],
  ['ex_one_rep_max', 'One rep max', 'Your heaviest lift, on a barbell'],
  ['ex_transposition', 'The Transposer', 'Written and sounding notes on piano keys'],
  ['ex_fish_weight', 'The one that got away', 'A fish that weighs itself'],
  ['ex_pizza', 'Pizza economics', 'Price per area, whatever the size'],
  ['ex_love_heart', 'Better together', 'Shared chores on a heart'],
  ['ex_photo_exposure', 'Photo exposure', 'Sun, sky, scene and camera in six joined blocks'],
  ['ex_star_navi', 'Star navigation', 'Altitude from latitude and hour angle on a grid'],
  ['LC_filter', 'LC filter and coil', 'Resonance and the winding of an air coil'],
  ['ex_amortized_loan', 'Loan payments', 'Contours for interest and years'],
  ['ex_dubois', 'Body surface area', 'The Du Bois formula'],
  ['ex_rfset', 'Transistor charge noise', 'Contours joined to parallel scales'],
  ['ex_second_order_eq', 'Quadratic equation', 'Both roots on one curved scale'],
  ['ex_compound_nomo_1', 'Compound nomogram 1', 'Types 1, 4 and 2 joined by tags'],
  ['ex_compound_nomo_2', 'Compound nomogram 2', 'A ladder between types 2 and 1'],
  ['ex_isopleth_1', 'Index lines on a curve', 'One line that meets a scale twice'],
  ['ex_isopleth_2', 'Many index lines', 'A hundred lines from a loop'],
  ['ex_type1_nomo_1', 'Type 1', 'Three parallel scales'],
  ['ex_type2_nomo_1', 'Type 2', 'N or Z chart'],
  ['ex_type3_nomo_1', 'Type 3', 'Six parallel scales'],
  ['ex_type4_nomo_1', 'Type 4', 'Proportion'],
  ['ex_type5_nomo_1', 'Type 5', 'Contour chart'],
  ['ex_type6_nomo_1', 'Type 6', 'Ladder'],
  ['ex_type7_nomo_1', 'Type 7', 'Reciprocal scales'],
  ['ex_type8_nomo_1', 'Type 8', 'Single scale'],
  ['ex_type9_nomo_1', 'Type 9', 'Determinant with a grid'],
  ['ex_type10_nomo_1', 'Type 10', 'Curved middle scale'],
  ['ex_axes_1', 'Linear scale', ''], ['ex_axes_2', 'Label levels', ''], ['ex_axes_3', 'Linear scale, three levels', ''], ['ex_axes_4', 'Added range', ''],
  ['ex_axes_4_1', 'Added range, finer ticks', ''], ['ex_axes_5', 'Points set by hand', ''], ['ex_axes_6', 'Lines set by hand', ''], ['ex_axes_7', 'Marks plus a finer range', ''],
  ['ex_axes_7_1', 'Arrows', ''], ['ex_axes_8', 'Curved scale', ''], ['ex_axes_8_1', 'Curved scale, turned labels', ''], ['ex_axes_9', 'Logarithmic scale', ''],
];
export const EXAMPLES = LIST.map(([id, name, about]) => ({ id, name, about, code: code[`../../examples/${id}.py`], thumb: thumbs[`./thumbs/${id}.png`] }));
