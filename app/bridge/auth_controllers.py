"""Controladores de autenticación y mantenimiento (Ctrl+M / Ctrl+P)."""
from __future__ import annotations

from PySide6.QtCore import Slot

from app.bridge.base import BaseController
from app.core.services.maintenance_service import (
    factory_reset,
    reset_operational_data,
)
from app.core.backup import BackupManager
from app.version import APP_VERSION


class AuthController(BaseController):
    """Login, credenciales de acceso y clave maestra."""

    @Slot(result=str)
    def appVersion(self) -> str:
        return APP_VERSION

    @Slot(result=str)
    def currentUser(self) -> str:
        return self.ctx.security.current_user

    @Slot(str, str, result=bool)
    def login(self, user: str, password: str) -> bool:
        return self.ctx.security.authenticate(user, password)

    @Slot(result=float)
    def lockedSeconds(self) -> float:
        return self.ctx.security.locked_seconds()

    @Slot(str, str, str, result=str)
    def changeCredentials(self, new_user: str, new_password: str, confirm: str) -> str:
        """Ctrl+M: cambia usuario y contraseña. Devuelve '' si todo salió bien."""
        if (new_password or "") != (confirm or ""):
            return "La contraseña y su confirmación no coinciden."
        try:
            self.ctx.security.change_login(new_user, new_password)
        except ValueError as exc:
            return str(exc)
        return ""

    # ---- Clave maestra ----------------------------------------------------

    @Slot(result=bool)
    def needsMasterSetup(self) -> bool:
        return not self.ctx.security.master_configured()

    @Slot(str, str, result=str)
    def configureMaster(self, password: str, confirm: str) -> str:
        try:
            self.ctx.security.configure_master(password, confirm)
        except ValueError as exc:
            return str(exc)
        return ""

    @Slot(str, result=bool)
    def verifyMaster(self, password: str) -> bool:
        return self.ctx.security.verify_master(password)

    @Slot(str, str, str, result=str)
    def changeMaster(self, current: str, new: str, confirm: str) -> str:
        try:
            self.ctx.security.change_master(current, new, confirm)
        except ValueError as exc:
            return str(exc)
        return ""


class MaintenanceController(BaseController):
    """Menú de mantenimiento (Ctrl+P). Todas las operaciones destructivas
    crean un respaldo automático antes de ejecutarse."""

    @Slot(str, result="QVariantMap")
    def backupNow(self, label: str) -> dict:
        try:
            path = self.ctx.backup.backup_now(label or "manual")
            return self._ok(path=str(path), name=path.name)
        except Exception as exc:
            return self._error(f"No se pudo crear el respaldo: {exc}")

    @Slot(result="QVariantList")
    def listBackups(self) -> list:
        backups = []
        for path in self.ctx.backup.list_backups():
            try:
                stat = path.stat()
                backups.append({
                    "name": path.name,
                    "path": str(path),
                    "size_kb": round(stat.st_size / 1024, 1),
                    "modified": __import__("datetime").datetime.fromtimestamp(
                        stat.st_mtime).strftime("%Y-%m-%d %H:%M"),
                })
            except OSError:
                continue
        return backups

    @Slot(str, result="QVariantMap")
    def restoreBackup(self, path: str) -> dict:
        try:
            pre_restore = self.ctx.backup.restore(__import__("pathlib").Path(path))
            self.ctx.db.reopen()
            return self._ok(pre_restore=str(pre_restore),
                            message="Respaldo restaurado. Reinicia el programa "
                                    "para ver todos los cambios.")
        except Exception as exc:
            return self._error(f"No se pudo restaurar: {exc}")

    @Slot(str, result="QVariantMap")
    def resetOperational(self, confirmation: str) -> dict:
        """Restablecer datos operativos (conserva negocio, catálogo y clientes)."""
        if (confirmation or "").strip().upper() != "BORRAR":
            return self._error("Escribe BORRAR para confirmar.")
        try:
            backup = self.ctx.backup.backup_now("pre_reset_parcial")
        except Exception as exc:
            return self._error(f"No se pudo crear el respaldo previo: {exc}")
        try:
            counts = reset_operational_data(self.ctx.db)
            total = sum(counts.values())
            return self._ok(backup=backup.name, deleted=total,
                            message=f"Datos operativos borrados ({total} registros). "
                                    f"Respaldo previo: {backup.name}")
        except Exception as exc:
            return self._error(f"Error al restablecer (no se aplicaron cambios): {exc}")

    @Slot(str, result="QVariantMap")
    def resetEverything(self, confirmation: str) -> dict:
        """Restablecer TODO el software (vuelve al asistente inicial)."""
        if (confirmation or "").strip().upper() != "REINICIAR":
            return self._error("Escribe REINICIAR para confirmar.")
        try:
            backup = self.ctx.backup.backup_now("pre_reset_total")
        except Exception as exc:
            return self._error(f"No se pudo crear el respaldo previo: {exc}")
        try:
            counts = factory_reset(self.ctx.db, self.ctx.settings)
            self.ctx.security.reset_all_credentials()
            total = sum(counts.values())
            return self._ok(backup=backup.name, deleted=total,
                            message=f"Se borró todo ({total} registros). "
                                    f"Respaldo previo: {backup.name}. "
                                    f"Reinicia el programa para usar el asistente inicial.")
        except Exception as exc:
            return self._error(f"Error al restablecer (no se aplicaron cambios): {exc}")
