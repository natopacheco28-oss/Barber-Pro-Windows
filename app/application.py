"""Ensamblado y arranque de Barber Pro Windows.

Flujo:
1. Carpeta portable + comprobación de permisos de escritura.
2. Logging rotativo en data/logs/app.log.
3. Base de datos + migraciones versionadas.
4. Servicios y controladores Qt; ventana principal en QML.
5. Respaldo automático al cerrar.
"""
from __future__ import annotations

import logging
import logging.handlers
import sys
import traceback

from PySide6.QtCore import QCoreApplication, QUrl, Qt
from PySide6.QtGui import QGuiApplication, QIcon
from PySide6.QtQml import QQmlApplicationEngine

from app.core.backup import BackupManager
from app.core.database import Database
from app.core.migrations import run_migrations
from app.core.paths import (
    backups_default_dir,
    database_path,
    config_file,
    ensure_directories,
    icon_asset_path,
    is_base_dir_writable,
    logs_dir,
    qml_dir,
    app_base_dir,
)
from app.core.security import SecurityService
from app.core.settings import Settings
from app.core.services.appointments_service import AppointmentsService
from app.core.services.barbers_service import BarbersService
from app.core.services.cash_service import CashService
from app.core.services.clients_service import ClientsService
from app.core.services.loyalty_service import LoyaltyService
from app.core.services.notifications_service import NotificationsService
from app.core.services.reports_service import ReportsService
from app.core.services.services_service import ServicesService
from app.context import ctx, init_context
from app.printing.printer import PrinterManager
from app.version import APP_NAME, APP_VERSION

log = logging.getLogger("barberpro")


def setup_logging() -> None:
    logs_dir().mkdir(parents=True, exist_ok=True)
    root = logging.getLogger("barberpro")
    root.setLevel(logging.INFO)

    file_handler = logging.handlers.RotatingFileHandler(
        logs_dir() / "app.log", maxBytes=1_000_000, backupCount=5, encoding="utf-8"
    )
    file_handler.setFormatter(logging.Formatter(
        "%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root.addHandler(file_handler)

    console = logging.StreamHandler()
    console.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
    root.addHandler(console)


def install_excepthook() -> None:
    def hook(exc_type, exc_value, exc_tb):
        text = "".join(traceback.format_exception(exc_type, exc_value, exc_tb))
        log.error("Error no capturado:\n%s", text)

    sys.excepthook = hook


def build_context() -> None:
    settings = Settings(config_file())
    db = Database(database_path()).connect()
    run_migrations(db, log=lambda msg: log.info(msg))

    security = SecurityService()
    backup = BackupManager(
        db_path=database_path,
        backup_dir=lambda: _backup_dir(settings),
        keep=int(settings.get("backup.keep", 10) or 10),
    )
    printer = PrinterManager(settings)

    notifications = NotificationsService(db, settings)
    loyalty = LoyaltyService(db, settings)
    clients = ClientsService(db)
    barbers = BarbersService(db)
    services = ServicesService(db)
    appointments = AppointmentsService(db)
    cash = CashService(db, loyalty=loyalty)
    reports = ReportsService(db)

    seeded = services.seed_defaults()
    if seeded:
        log.info("Catálogo inicial: %d servicios creados", seeded)

    init_context(
        settings=settings,
        db=db,
        security=security,
        backup=backup,
        printer=printer,
        clients=clients,
        barbers=barbers,
        services=services,
        appointments=appointments,
        cash=cash,
        loyalty=loyalty,
        notifications=notifications,
        reports=reports,
    )


def _backup_dir(settings):
    from pathlib import Path

    configured = str(settings.get("paths.backup_dir", "") or "").strip()
    return Path(configured) if configured else backups_default_dir()


def _auto_backup() -> None:
    try:
        if ctx.settings and ctx.settings.get("backup.auto_on_close", True):
            path = ctx.backup.backup_now("auto_close")
            log.info("Respaldo automático creado: %s", path)
    except Exception as exc:  # nunca impedir el cierre
        log.warning("No se pudo crear el respaldo automático: %s", exc)


def run() -> int:
    QCoreApplication.setAttribute(Qt.ApplicationAttribute.AA_EnableHighDpiScaling)

    app = QGuiApplication(sys.argv)
    app.setApplicationName(APP_NAME)
    app.setApplicationDisplayName(f"{APP_NAME} — Administración profesional de barberías")
    app.setApplicationVersion(APP_VERSION)
    app.setOrganizationName("Barber Pro")

    ensure_directories()
    if not is_base_dir_writable():
        log.error("Sin permisos de escritura en %s", app_base_dir())
        return 1

    setup_logging()
    install_excepthook()
    log.info("Barber Pro %s — carpeta base: %s", APP_VERSION, app_base_dir())

    try:
        build_context()
    except Exception:
        log.exception("Fallo al inicializar la base de datos")
        return 1

    # Configurar clave maestra por defecto (1208) si es primer arranque
    if ctx.security and not ctx.security.master_configured():
        try:
            ctx.security.configure_master("1208", "1208")
            log.info("Clave maestra por defecto configurada: 1208")
        except Exception as exc:
            log.warning("No se pudo configurar clave maestra por defecto: %s", exc)

    icon = icon_asset_path()
    if icon.exists():
        app.setWindowIcon(QIcon(str(icon)))

    app.aboutToQuit.connect(_auto_backup)

    from app.bridge.auth_controllers import AuthController, MaintenanceController
    from app.bridge.appointments_controllers import AppointmentsController
    from app.bridge.cash_controllers import (
        CashController,
        LoyaltyController,
        NotificationsController,
        ReportsController,
    )
    from app.bridge.controllers import (
        BarbersController,
        ClientsController,
        ServicesController,
    )
    from app.bridge.settings_controllers import SettingsController, WhatsAppController

    engine = QQmlApplicationEngine()
    engine.addImportPath(str(qml_dir()))

    # Determinar firstRun ANTES de cargar QML (master ya configurado arriba)
    first_run = not ctx.security.master_configured()

    ctx_props = {
        "Auth": AuthController(),
        "Maintenance": MaintenanceController(),
        "ClientsCtl": ClientsController(),
        "BarbersCtl": BarbersController(),
        "ServicesCtl": ServicesController(),
        "AppointmentsCtl": AppointmentsController(),
        "CashCtl": CashController(),
        "LoyaltyCtl": LoyaltyController(),
        "NotificationsCtl": NotificationsController(),
        "ReportsCtl": ReportsController(),
        "SettingsCtl": SettingsController(),
        "WhatsAppCtl": WhatsAppController(),
    }
    for name, obj in ctx_props.items():
        engine.rootContext().setContextProperty(name, obj)

    main_qml = qml_dir() / "Main.qml"
    engine.load(QUrl.fromLocalFile(str(main_qml)))
    if not engine.rootObjects():
        log.error("No se pudo cargar %s", main_qml)
        return 1

    # Pasar firstRun al root object tras cargar
    root = engine.rootObjects()[0]
    root.setProperty("firstRun", first_run)

    return app.exec()
