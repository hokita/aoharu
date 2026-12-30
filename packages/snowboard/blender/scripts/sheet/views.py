import pathlib

SHEET = pathlib.Path(__file__).resolve().parents[2] / 'reference' / 'design-sheet.png'

VIEWS = {
    'posed': (0.03, 0.345, 0.0, 0.99),
    'front': (0.37, 0.59, 0.0, 0.66),
    'side': (0.63, 0.745, 0.0, 0.66),
    'back': (0.765, 0.99, 0.0, 0.66),
    'deck': (0.426, 0.882, 0.68, 0.822),
    'base': (0.426, 0.882, 0.829, 0.968),
}
