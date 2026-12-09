from PySide6.QtCore import QObject,Slot,Signal
class AuthBridge(QObject):
    authenticated=Signal(bool)
    def __init__(self,security,parent=None): super().__init__(parent); self.security=security
    @Slot(str,str,result=bool)
    def login(self,user,password):
        ok=self.security.authenticate(user,password); self.authenticated.emit(ok); return ok
    @Slot(result=bool)
    def needsMasterSetup(self): return not self.security.master_configured()
    @Slot(str,result=str)
    def configureMaster(self,password):
        try: self.security.set_master(password); return ""
        except Exception as e: return str(e)
    @Slot(str,result=bool)
    def verifyMaster(self,password): return self.security.verify_master(password)
    @Slot(str,str,result=str)
    def changeLogin(self,user,password):
        try: self.security.change_login(user,password); return ""
        except Exception as e: return str(e)
