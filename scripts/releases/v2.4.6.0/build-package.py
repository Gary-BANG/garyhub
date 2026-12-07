"""Build the reviewed Mistlight Ferry overlay."""
import argparse
import sys
from pathlib import Path

VERSION = '2.4.6.0'
BASE = '1566ef4dba7a6d8511499fa756a648b4770a1008'
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/updater'))
from build_overlay import build

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output')
    build(ROOT, HERE, parser.parse_args().output)
