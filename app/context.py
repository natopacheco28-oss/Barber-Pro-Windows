"""Contexto de ejecución: servicios vivos de la aplicación."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional


@dataclass
class AppContext:
    settings: Optional[object] = None
    db: Optional[object] = None
    security: Optional[object] = None
    backup: Optional[object] = None
    printer: Optional[object] = None
    clients: Optional[object] = None
    barbers: Optional[object] = None
    services: Optional[object] = None
    appointments: Optional[object] = None
    cash: Optional[object] = None
    loyalty: Optional[object] = None
    notifications: Optional[object] = None
    reports: Optional[object] = None


ctx = AppContext()


def init_context(**kwargs) -> AppContext:
    for key, value in kwargs.items():
        setattr(ctx, key, value)
    return ctx
