"""Build v2.4.4.3 (Treasure Dash maps, item slots, weapons and places) with the shared, strict upgrade packager."""
import argparse
import sys
from pathlib import Path

VERSION = '2.4.4.3'
BASE = 'fddd4ceb01c3253acef7f7e55ff85bef58231243'
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/updater'))
from build_overlay import build

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output')
    build(ROOT, HERE, parser.parse_args().output)
