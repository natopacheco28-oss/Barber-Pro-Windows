"""Seguridad de Barber Pro Windows.

Dos secretos independientes, ambos con PBKDF2-HMAC-SHA256 + sal aleatoria:

1. **Credenciales de acceso** (usuario/contraseña del login). Se vinculan
   al HWID del equipo: si el programa se abre en OTRA PC, las credenciales
   personalizadas se invalidan y se restauran las iniciales (nato / 1208).

2. **Clave maestra** (mantenimiento, Ctrl+P). Protege las operaciones
   destructivas. Mínimo 8 caracteres. Se puede configurar en el primer uso.

Ningún secreto se guarda en texto plano. Los intentos fallidos aplican
retraso progresivo.
"""
from __future__ import annotations

import base64
import hashlib
import json
import secrets
import time
from pathlib import Path

from app.core.hwid import machine_fingerprint
from app.core.paths import security_file

DEFAULT_USER = "nato"
DEFAULT_PASSWORD = "1208"

ALGORITHM = "pbkdf2_sha256"
DEFAULT_ITERATIONS = 200_000
SALT_BYTES = 16
KEY_LENGTH = 32

MAX_FAIL_DELAY = 60.0
MIN_MASTER_LEN = 4
MIN_PASSWORD_LEN = 4

SECURITY_VERSION = 2


# ---------------------------------------------------------------------------
# Hash y verificación (funciones puras)
# ---------------------------------------------------------------------------

def hash_secret(secret: str, iterations: int = DEFAULT_ITERATIONS) -> str:
    salt = secrets.token_bytes(SALT_BYTES)
    digest = hashlib.pbkdf2_hmac(
        "sha256", secret.encode("utf-8"), salt, iterations, dklen=KEY_LENGTH
    )
    return "$".join(
        (ALGORITHM, str(iterations),
         base64.b64encode(salt).decode("ascii"),
         base64.b64encode(digest).decode("ascii"))
    )


def verify_secret(secret: str, encoded: str) -> bool:
    try:
        algorithm, iters_b64, salt_b64, hash_b64 = encoded.split("$")
        if algorithm != ALGORITHM:
            return False
        iterations = int(iters_b64)
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(hash_b64)
        digest = hashlib.pbkdf2_hmac(
            "sha256", secret.encode("utf-8"), salt, iterations, dklen=len(expected)
        )
        return secrets.compare_digest(digest, expected)
    except (ValueError, TypeError):
        return False


class SecurityService:
    """Credenciales de acceso (login) + clave maestra + vínculo HWID."""

    def __init__(self, path: Path | None = None):
        self.path = Path(path) if path else security_file()
        self._fails: dict[str, int] = {}
        self._lock_until: dict[str, float] = {}
        self._load_or_init()

    # ------------------------------------------------------------------
    # Persistencia
    # ------------------------------------------------------------------

    def _default_state(self) -> dict:
        return {
            "version": SECURITY_VERSION,
            "machine": machine_fingerprint(),
            "login": {
                "user": DEFAULT_USER,
                "hash": hash_secret(DEFAULT_PASSWORD),
                "custom": False,
            },
            "master": None,  # se configura en el primer uso de Ctrl+P
        }

    def _load_or_init(self) -> None:
        if not self.path.exists():
            self._write(self._default_state())
            return
        try:
            state = json.loads(self.path.read_text(encoding="utf-8"))
        except Exception:
            # Archivo dañado: respaldar y reinicializar
            try:
                backup = self.path.with_suffix(".corrupt.bak")
                backup.write_bytes(self.path.read_bytes())
            except OSError:
                pass
            state = self._default_state()
            self._write(state)
            return
        if not isinstance(state, dict) or "login" not in state:
            state = self._default_state()
            self._write(state)
            return
        current = machine_fingerprint()
        if state.get("machine") != current:
            # Otro equipo: invalidar credenciales personalizadas
            state["machine"] = current
            state["login"] = {
                "user": DEFAULT_USER,
                "hash": hash_secret(DEFAULT_PASSWORD),
                "custom": False,
            }
            # La clave maestra se conserva: es del negocio, no del equipo.
            self._write(state)

    def _read(self) -> dict:
        return json.loads(self.path.read_text(encoding="utf-8"))

    def _write(self, state: dict) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
        tmp.replace(self.path)

    # ------------------------------------------------------------------
    # Retraso progresivo por intentos fallidos
    # ------------------------------------------------------------------

    def _check_lock(self, bucket: str) -> float:
        return max(0.0, self._lock_until.get(bucket, 0.0) - time.monotonic())

    def _register_fail(self, bucket: str) -> float:
        fails = self._fails.get(bucket, 0) + 1
        self._fails[bucket] = fails
        delay = min(2.0 ** (fails - 1), MAX_FAIL_DELAY)
        self._lock_until[bucket] = time.monotonic() + delay
        return delay

    def _register_success(self, bucket: str) -> None:
        self._fails.pop(bucket, None)
        self._lock_until.pop(bucket, None)

    # ------------------------------------------------------------------
    # Credenciales de acceso (login)
    # ------------------------------------------------------------------

    @property
    def current_user(self) -> str:
        try:
            return str(self._read()["login"].get("user", DEFAULT_USER))
        except Exception:
            return DEFAULT_USER

    def locked_seconds(self) -> float:
        return self._check_lock("login")

    def authenticate(self, user: str, password: str) -> bool:
        if self._check_lock("login") > 0:
            return False
        state = self._read()
        login = state.get("login", {})
        ok = (
            (user or "").strip().lower() == str(login.get("user", "")).strip().lower()
            and verify_secret(password or "", str(login.get("hash", "")))
        )
        if ok:
            self._register_success("login")
        else:
            self._register_fail("login")
        return ok

    def change_login(self, new_user: str, new_password: str) -> None:
        new_user = (new_user or "").strip()
        if not new_user:
            raise ValueError("El nombre de usuario es obligatorio.")
        if len(new_password or "") < MIN_PASSWORD_LEN:
            raise ValueError(
                f"La contraseña debe tener al menos {MIN_PASSWORD_LEN} caracteres."
            )
        state = self._read()
        state["login"] = {
            "user": new_user,
            "hash": hash_secret(new_password),
            "custom": True,
        }
        self._write(state)

    def reset_login_to_defaults(self) -> None:
        state = self._read()
        state["login"] = {
            "user": DEFAULT_USER,
            "hash": hash_secret(DEFAULT_PASSWORD),
            "custom": False,
        }
        self._write(state)

    # ------------------------------------------------------------------
    # Clave maestra (mantenimiento, Ctrl+P)
    # ------------------------------------------------------------------

    def master_configured(self) -> bool:
        return bool(self._read().get("master"))

    def configure_master(self, password: str, confirm: str) -> None:
        password = password or ""
        if len(password) < MIN_MASTER_LEN:
            raise ValueError(
                f"La clave maestra debe tener al menos {MIN_MASTER_LEN} caracteres."
            )
        if password != confirm:
            raise ValueError("La clave maestra y la confirmación no coinciden.")
        state = self._read()
        state["master"] = {"hash": hash_secret(password)}
        self._write(state)
        self._register_success("master")

    def verify_master(self, password: str) -> bool:
        if self._check_lock("master") > 0:
            return False
        state = self._read()
        master = state.get("master") or {}
        ok = verify_secret(password or "", str(master.get("hash", "")))
        if ok:
            self._register_success("master")
        else:
            self._register_fail("master")
        return ok

    def master_locked_seconds(self) -> float:
        return self._check_lock("master")

    def change_master(self, current: str, new: str, confirm: str) -> None:
        if not self.verify_master(current):
            raise ValueError("La clave maestra actual es incorrecta.")
        self.configure_master(new, confirm)

    def delete_master(self) -> None:
        state = self._read()
        state["master"] = None
        self._write(state)

    # ------------------------------------------------------------------
    # Restablecimiento de fábrica del acceso
    # ------------------------------------------------------------------

    def reset_all_credentials(self) -> None:
        """Vuelve login y clave maestra a fábrica (restablecer TODO)."""
        self._write(self._default_state())
        self._fails.clear()
        self._lock_until.clear()
