"""Build v2.4.5.1 (the Go computer on a KataGo network; focus lengths and white noise up front) with the shared, strict upgrade packager."""
import argparse
import sys
from pathlib import Path

VERSION = '2.4.5.1'
BASE = '209636b20c3e62039ecca8b584dd03b5197e1632'
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts/updater'))
from build_overlay import build

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output')
    build(ROOT, HERE, parser.parse_args().output)
