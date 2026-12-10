"""Base común para los controladores QML."""
from __future__ import annotations

from PySide6.QtCore import QObject

from app.context import ctx


class BaseController(QObject):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.ctx = ctx

    @staticmethod
    def _error(message: str, **extra) -> dict:
        result = {"ok": False, "error": str(message)}
        result.update(extra)
        return result

    @staticmethod
    def _ok(**kwargs) -> dict:
        result = {"ok": True}
        result.update(kwargs)
        return result
