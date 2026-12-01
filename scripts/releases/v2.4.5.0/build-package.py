"""Build v2.4.5.0 (course deadlines, the focus timer, Classic Boards and Maze Duo) with the shared, strict upgrade packager."""
import argparse
import sys
from pathlib import Path

VERSION = '2.4.5.0'
BASE = '9e82c55998c8435f24e3523126faa573d2210f14'
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/updater'))
from build_overlay import build

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output')
    build(ROOT, HERE, parser.parse_args().output)
