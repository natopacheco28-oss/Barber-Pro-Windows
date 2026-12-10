"""Respaldos de la base de datos de Barber Pro Windows.

- Respaldo automático al cerrar el programa y respaldos manuales.
- Restauración segura: antes de sobrescribir se guarda una copia previa.
- Retención configurable (por defecto se conservan los últimos 10).
"""
from __future__ import annotations

import shutil
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Callable


class BackupManager:
    """Crea, lista, poda y restaura respaldos del archivo SQLite."""

    def __init__(
        self,
        db_path: Callable[[], Path],
        backup_dir: Callable[[], Path],
        keep: int = 10,
    ):
        self._db_path = db_path
        self._backup_dir = backup_dir
        self.keep = keep

    def backup_now(self, label: str = "manual") -> Path:
        src = self._db_path()
        if not src.exists():
            raise FileNotFoundError(f"No existe la base de datos: {src}")

        dest_dir = self._backup_dir()
        dest_dir.mkdir(parents=True, exist_ok=True)

        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_label = "".join(c if c.isalnum() or c in "-_" else "_" for c in label)
        dest = dest_dir / f"backup_{stamp}_{safe_label}.db"
        counter = 1
        while dest.exists():
            dest = dest_dir / f"backup_{stamp}_{counter}_{safe_label}.db"
            counter += 1

        shutil.copy2(src, dest)
        self.prune()
        return dest

    def prune(self) -> None:
        backups = self.list_backups()
        for old in backups[self.keep:]:
            try:
                old.unlink(missing_ok=True)
            except OSError:
                pass

    def list_backups(self) -> list[Path]:
        d = self._backup_dir()
        if not d.exists():
            return []
        return sorted(
            d.glob("backup_*.db"), key=lambda p: p.stat().st_mtime, reverse=True
        )

    def restore(self, backup: Path) -> Path:
        """Restaura un respaldo; devuelve la ruta de la copia previa."""
        backup = Path(backup)
        if not backup.exists():
            raise FileNotFoundError(f"El respaldo no existe: {backup}")

        try:
            with sqlite3.connect(f"file:{backup}?mode=ro", uri=True) as conn:
                conn.execute("PRAGMA schema_version").fetchone()
        except sqlite3.DatabaseError as exc:
            raise ValueError(f"El archivo no es una base de datos válida: {exc}") from exc

        pre_restore = self.backup_now("pre_restore")
        shutil.copy2(backup, self._db_path())
        return pre_restore
