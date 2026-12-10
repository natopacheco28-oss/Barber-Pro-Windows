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
import os
import sys
import traceback

from PySide6.QtCore import (
    QCoreApplication,
    QLocale,
    QSize,
    QUrl,
    Qt,
    qInstallMessageHandler,
)
from PySide6.QtGui import QGuiApplication, QIcon
from PySide6.QtQuick import QQuickView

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

    # En el .exe sin consola sys.stderr es None: solo se registra en el archivo.
    if sys.stderr is not None:
        console = logging.StreamHandler()
        console.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
        root.addHandler(console)


def install_qml_log() -> None:
    """Manda los avisos de QML al archivo de registro (sin consola no se ven)."""

    def handler(mode, context, message):
        log.warning("Qt: %s", message)

    qInstallMessageHandler(handler)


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


def _enable_windows_dpi_awareness() -> None:
    """Avisa a Windows que el programa dibuja en píxeles reales.

    Sin esto, Windows estira la ventana (125 %, 150 %…) y todo se ve
    borroso, como de baja resolución.
    """
    if sys.platform != "win32":
        return
    try:
        import ctypes

        ctypes.windll.shcore.SetProcessDpiAwareness(2)  # por monitor
    except Exception:
        try:
            import ctypes

            ctypes.windll.user32.SetProcessDPIAware()
        except Exception as exc:  # pragma: no cover
            log.warning("No se pudo activar la nitidez de pantalla: %s", exc)


def run() -> int:
    _enable_windows_dpi_awareness()
    os.environ.setdefault("QT_ENABLE_HIGHDPI_SCALING", "1")
    QCoreApplication.setAttribute(Qt.ApplicationAttribute.AA_EnableHighDpiScaling)
    # Escalas fraccionarias exactas (125 %, 150 %) en vez de redondear a 1 o 2.
    try:
        QGuiApplication.setHighDpiScaleFactorRoundingPolicy(
            Qt.HighDpiScaleFactorRoundingPolicy.PassThrough)
    except Exception as exc:  # pragma: no cover
        log.warning("No se pudo fijar la escala de pantalla: %s", exc)

    # El estilo nativo de Windows ignora los fondos y textos personalizados de
    # los controles QML (botones y campos salen descuadrados y sin estilo).
    # "Basic" permite personalizarlos y se comporta igual en todos los equipos.
    os.environ.setdefault("QT_QUICK_CONTROLS_STYLE", "Basic")
    try:
        from PySide6.QtQuickControls2 import QQuickStyle
        QQuickStyle.setStyle("Basic")
    except Exception as exc:  # pragma: no cover - solo informativo
        log.warning("No se pudo fijar el estilo Basic: %s", exc)

    # Fechas, días y meses en español.
    QLocale.setDefault(QLocale(QLocale.Language.Spanish, QLocale.Country.Mexico))

    app = QGuiApplication(sys.argv)

    # Fuente del sistema con suavizado: evita letras "pixeladas".
    try:
        from PySide6.QtGui import QFont

        app.setFont(QFont("Segoe UI", 10))
    except Exception as exc:  # pragma: no cover
        log.warning("No se pudo fijar la fuente: %s", exc)

    # Modo claro SIEMPRE: si Windows está en modo oscuro, Qt pinta diálogos y
    # menús oscuros y los textos claros se pierden sobre el fondo blanco.
    try:
        app.styleHints().setColorScheme(Qt.ColorScheme.Light)
    except Exception as exc:  # versión de Qt sin setColorScheme
        log.warning("No se pudo fijar el esquema de color claro: %s", exc)
    from PySide6.QtGui import QColor, QPalette
    palette = QPalette()
    palette.setColor(QPalette.ColorRole.Window, QColor("#ffffff"))
    palette.setColor(QPalette.ColorRole.WindowText, QColor("#111827"))
    palette.setColor(QPalette.ColorRole.Base, QColor("#ffffff"))
    palette.setColor(QPalette.ColorRole.AlternateBase, QColor("#f4f6f9"))
    palette.setColor(QPalette.ColorRole.Text, QColor("#111827"))
    palette.setColor(QPalette.ColorRole.Button, QColor("#ffffff"))
    palette.setColor(QPalette.ColorRole.ButtonText, QColor("#111827"))
    palette.setColor(QPalette.ColorRole.ToolTipBase, QColor("#ffffff"))
    palette.setColor(QPalette.ColorRole.ToolTipText, QColor("#111827"))
    palette.setColor(QPalette.ColorRole.PlaceholderText, QColor("#6b7280"))
    palette.setColor(QPalette.ColorRole.Highlight, QColor("#2563eb"))
    palette.setColor(QPalette.ColorRole.HighlightedText, QColor("#ffffff"))
    app.setPalette(palette)

    app.setApplicationName(APP_NAME)
    app.setApplicationDisplayName(f"{APP_NAME} — Administración profesional de barberías")
    app.setApplicationVersion(APP_VERSION)
    app.setOrganizationName("Barber Pro")

    ensure_directories()
    if not is_base_dir_writable():
        log.error("Sin permisos de escritura en %s", app_base_dir())
        return 1

    setup_logging()
    install_qml_log()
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

    # Determinar firstRun ANTES de cargar QML: el asistente sale si el negocio no está configurado.
    first_run = not bool(ctx.settings.get("business.configured", False))

    view = QQuickView()
    view.setColor(QColor("#f4f6f9"))
    view.engine().addImportPath(str(qml_dir()))
    view.setTitle(f"{APP_NAME} — Administración profesional de barberías")
    view.setResizeMode(QQuickView.ResizeMode.SizeRootObjectToView)

    # La ventana se abre dentro de la pantalla del equipo, con margen para la
    # barra de tareas, y nunca más grande que 1320 x 760.
    width, height = 1320, 760
    screen = app.primaryScreen()
    if screen is not None:
        avail = screen.availableGeometry()
        width = min(width, max(1024, avail.width() - 40))
        height = min(height, max(620, avail.height() - 60))
    view.setMinimumSize(QSize(min(1024, width), min(620, height)))
    view.resize(width, height)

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
        view.engine().rootContext().setContextProperty(name, obj)

    main_qml = qml_dir() / "Main.qml"
    log.info("Cargando QML: %s", main_qml)
    view.setSource(QUrl.fromLocalFile(str(main_qml)))
    if view.status() == QQuickView.Error:
        for err in view.errors():
            log.error("QML ERROR: %s", err.toString())
        return 1

    root = view.rootObject()
    if root is None:
        log.error("No se pudo cargar %s", main_qml)
        return 1

    # Pasar firstRun al root object tras cargar
    root.setProperty("firstRun", first_run)

    view.show()
    view.raise_()
    view.requestActivate()
    log.info("Ventana visible: %s (firstRun=%s)", view.isVisible(), first_run)

    return app.exec()
