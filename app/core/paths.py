from pathlib import Path
import sys
APP_DIR = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parents[2]
DATA_DIR = APP_DIR / "data"
BACKUP_DIR = APP_DIR / "backups"
DB_PATH = DATA_DIR / "barber_pro.db"
SECURITY_PATH = DATA_DIR / "security.json"
def ensure_directories():
    for p in (DATA_DIR, BACKUP_DIR, DATA_DIR / "imgs", DATA_DIR / "logs"):
        p.mkdir(parents=True, exist_ok=True)
