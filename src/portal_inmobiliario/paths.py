"""Files and folders of the repository that the code reads or writes.

The package is installed in editable mode (pip install -r requirements.txt), so it always runs
from the repository and can find these by its own location.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # src/portal_inmobiliario/paths.py -> repository root

ENV_FILE = ROOT / '.env'                    # pipeline secrets, never committed
WEB_ENV_FILE = ROOT / 'web' / '.env.local'  # the web app's public Supabase settings
MIGRATIONS_DIR = ROOT / 'sql' / 'migrations'
GEO_DIR = ROOT / 'data' / 'geo'             # zoning blocks, one GeoJSON file per commune
BACKUP_DIR = ROOT / 'backups'               # exports of user_listing_state, ignored by git
