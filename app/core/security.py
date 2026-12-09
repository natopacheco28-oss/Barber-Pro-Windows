import hashlib,hmac,json,os,platform,uuid,time
from app.core.paths import SECURITY_PATH,ensure_directories
DEFAULT_USER="nato"
DEFAULT_PASSWORD="1208"
ITERATIONS=240000
def machine_fingerprint():
    raw="|".join((platform.system(),platform.machine(),platform.node(),str(uuid.getnode())))
    return hashlib.sha256(raw.encode()).hexdigest()
def _hash(secret,salt):
    return hashlib.pbkdf2_hmac("sha256",secret.encode(),salt,ITERATIONS).hex()
class SecurityService:
    def __init__(self):
        ensure_directories(); self.path=SECURITY_PATH
        if not self.path.exists():
            salt=os.urandom(16)
            self._write({"schema":1,"machine":machine_fingerprint(),"login_user":DEFAULT_USER,"login_salt":salt.hex(),"login_hash":_hash(DEFAULT_PASSWORD,salt),"master_salt":"","master_hash":"","failed":0,"locked_until":0})
        self._check_machine()
    def _read(self): return json.loads(self.path.read_text(encoding="utf-8"))
    def _write(self,data):
        tmp=self.path.with_suffix(".tmp"); tmp.write_text(json.dumps(data,indent=2),encoding="utf-8"); os.replace(tmp,self.path)
    def _check_machine(self):
        d=self._read()
        if not hmac.compare_digest(d.get("machine",""),machine_fingerprint()):
            salt=os.urandom(16)
            d.update(machine=machine_fingerprint(),login_user=DEFAULT_USER,login_salt=salt.hex(),login_hash=_hash(DEFAULT_PASSWORD,salt),failed=0,locked_until=0)
            self._write(d)
    def authenticate(self,user,password):
        d=self._read()
        if time.time()<float(d.get("locked_until",0)): return False
        ok=user==d["login_user"] and hmac.compare_digest(_hash(password,bytes.fromhex(d["login_salt"])),d["login_hash"])
        if ok: d.update(failed=0,locked_until=0)
        else:
            d["failed"]=int(d.get("failed",0))+1
            d["locked_until"]=time.time()+min(60,2**min(d["failed"]-1,6))
        self._write(d); return ok
    def change_login(self,user,password):
        if not user.strip() or len(password)<4: raise ValueError("Usuario obligatorio y contraseña de al menos 4 caracteres.")
        d=self._read(); salt=os.urandom(16)
        d.update(login_user=user.strip(),login_salt=salt.hex(),login_hash=_hash(password,salt)); self._write(d)
    def master_configured(self): return bool(self._read().get("master_hash"))
    def verify_master(self,password):
        d=self._read()
        return bool(d.get("master_hash")) and hmac.compare_digest(_hash(password,bytes.fromhex(d["master_salt"])),d["master_hash"])
    def set_master(self,password):
        if len(password)<8: raise ValueError("La clave maestra debe tener al menos 8 caracteres.")
        d=self._read(); salt=os.urandom(16)
        d.update(master_salt=salt.hex(),master_hash=_hash(password,salt)); self._write(d)
