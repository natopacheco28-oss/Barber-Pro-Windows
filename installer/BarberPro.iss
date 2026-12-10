; Barber Pro Windows - Inno Setup Installer Script
; Compilar con: ISCC.exe BarberPro.iss  (requiere Inno Setup 6+)
;
; - Pide la carpeta de instalación (el cliente la elige) y crea acceso
;   directo en el Escritorio al terminar.
; - La carpeta por defecto es C:\BarberPro (con permisos de escritura,
;   porque la app guarda base de datos/config/backups junto al .exe).

#define MyAppName "Barber Pro"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Nathanael Pacheco"
#define MyAppURL "https://github.com/natopacheco28-oss/Barber-Pro-Windows"
#define MyAppExeName "BarberPro.exe"

[Setup]
AppId={{A1B2C3D4-E5F6-7890-ABCD-EF1234567890}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
; El instalador pregunta que carpeta (DefaultDirName) y la respeta al reinstalar
DefaultDirName=C:\BarberPro
DisableProgramGroupPage=yes
DisableDirPage=no
LicenseFile=..\LICENSE.txt
OutputDir=..\dist\installer
OutputBaseFilename=BarberPro-Setup
SetupIconFile=..\assets\icon.ico
Compression=lzma
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
UsePreviousAppDir=yes
UsePreviousGroup=no
UsePreviousLanguage=no
UsePreviousTasks=no
RestartIfNeededByRun=false

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: checkedonce

[Files]
; Solo archivos del programa. NUNCA copiar data/ ni backups/ del equipo de
; desarrollo (traerian base de datos, claves y respaldos del autor).
Source: "..\dist\BarberPro\BarberPro.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\dist\BarberPro\_internal\*"; DestDir: "{app}\_internal"; Flags: ignoreversion recursesubdirs createallsubdirs

[Dirs]
Name: "{app}\data"; Permissions: users-full
Name: "{app}\backups"; Permissions: users-full

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{group}\Desinstalar {#MyAppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; Conservar datos del cliente: no borrar data\ ni backups\ al desinstalar.

[Registry]
; Desactivar escalado DPI automatico en Windows (la app maneja su propio escalado)
Root: HKCU; Subkey: "Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers"; ValueType: string; ValueName: "{app}\{#MyAppExeName}"; ValueData: "~DPIUNAWARE"; Flags: uninsdeletevalue

[Code]
function InitializeSetup(): Boolean;
begin
  Result := True;
end;

var ResultCode: Integer;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then begin
    // Asegurar que las carpetas de datos tengan permisos de escritura
    ForceDirectories(ExpandConstant('{app}\data'));
    ForceDirectories(ExpandConstant('{app}\backups'));
    Exec('icacls.exe', ExpandConstant('"{app}\data" /grant "Users:(OI)(CI)F" /T'), '', SW_HIDE, ewNoWait, ResultCode);
    Exec('icacls.exe', ExpandConstant('"{app}\backups" /grant "Users:(OI)(CI)F" /T'), '', SW_HIDE, ewNoWait, ResultCode);
  end;
end;
