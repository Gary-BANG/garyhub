"""Build v2.4.4.4 (Treasure Dash walks, item offers and robbery on a tile) with the shared, strict upgrade packager."""
import argparse
import sys
from pathlib import Path

VERSION = '2.4.4.4'
BASE = '577b523246b3838a9d6adaf9bf1cff42132ff7b6'
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/updater'))
from build_overlay import build

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output')
    build(ROOT, HERE, parser.parse_args().output)
