var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main/printing/win32.ts
var win32_exports = {};
__export(win32_exports, {
  enumPrintersNative: () => enumPrintersNative,
  readMachineGuid: () => readMachineGuid
});
module.exports = __toCommonJS(win32_exports);

// src/main/logger.ts
var import_node_fs = __toESM(require("node:fs"));
var import_node_path2 = __toESM(require("node:path"));

// src/main/paths.ts
var import_node_path = __toESM(require("node:path"));
var electronApp;
function getApp() {
  if (electronApp !== void 0) return electronApp;
  try {
    const electron = require("electron");
    electronApp = electron.app ?? null;
  } catch {
    electronApp = null;
  }
  return electronApp;
}
function appBaseDir() {
  const app = getApp();
  if (app && app.isPackaged) {
    return import_node_path.default.dirname(app.getPath("exe"));
  }
  const forced = process.env.BARBER_BASE_DIR?.trim();
  if (forced) return import_node_path.default.resolve(forced);
  return app ? app.getAppPath() : process.cwd();
}
function dataDir() {
  return import_node_path.default.join(appBaseDir(), "data");
}
function logsDir() {
  return import_node_path.default.join(dataDir(), "logs");
}

// src/main/logger.ts
var MAX_BYTES = 1e6;
var BACKUP_COUNT = 5;
var logFile = "";
var streamOk = true;
function ensureLogFile() {
  if (logFile) return;
  try {
    import_node_fs.default.mkdirSync(logsDir(), { recursive: true });
    logFile = import_node_path2.default.join(logsDir(), "app.log");
    if (import_node_fs.default.existsSync(logFile) && import_node_fs.default.statSync(logFile).size > MAX_BYTES) {
      rotate();
    }
  } catch {
    streamOk = false;
  }
}
function rotate() {
  try {
    for (let i = BACKUP_COUNT - 1; i >= 1; i--) {
      const src = `${logFile}.${i}`;
      const dst = `${logFile}.${i + 1}`;
      if (import_node_fs.default.existsSync(src)) import_node_fs.default.renameSync(src, dst);
    }
    if (import_node_fs.default.existsSync(logFile)) import_node_fs.default.renameSync(logFile, `${logFile}.1`);
  } catch {
  }
}
function timestamp() {
  const now = /* @__PURE__ */ new Date();
  const pad = (n, width = 2) => String(n).padStart(width, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}
function write(level, message) {
  ensureLogFile();
  const line = `${timestamp()} ${level} barberpro: ${message}
`;
  if (streamOk) {
    try {
      if (import_node_fs.default.existsSync(logFile) && import_node_fs.default.statSync(logFile).size > MAX_BYTES) rotate();
      import_node_fs.default.appendFileSync(logFile, line, "utf-8");
    } catch {
      streamOk = false;
    }
  }
  if (process.env.BARBER_DEV !== "0") {
    console.log(`[${level}] ${message}`);
  }
}
var log = {
  info: (message) => write("INFO", message),
  warn: (message) => write("WARNING", message),
  error: (message, error) => {
    const detail = error instanceof Error ? `${error.message}
${error.stack ?? ""}` : String(error ?? "");
    write("ERROR", detail ? `${message}
${detail}` : message);
  }
};

// src/main/printing/win32.ts
var HKEY_LOCAL_MACHINE = 2147483650;
var REG_SZ = 1;
var KEY_QUERY_VALUE = 1;
var PRINTER_ENUM_LOCAL = 2;
var PRINTER_ENUM_CONNECTIONS = 4;
var PRINTER_ATTRIBUTE_DEFAULT = 4;
var api;
function loadKoffi() {
  return require("koffi");
}
function loadApi() {
  if (api !== void 0) return api;
  try {
    const koffi = loadKoffi();
    const advapi32 = koffi.load("advapi32.dll");
    const winspool = koffi.load("winspool.drv");
    const PRINTER_INFO_2W = koffi.pointer(
      "PRINTER_INFO_2W",
      koffi.struct({
        pPrinterName: "char16_t *",
        pServerName: "char16_t *",
        pShareName: "char16_t *",
        pPortName: "char16_t *",
        pDriverName: "char16_t *",
        pComment: "char16_t *",
        pLocation: "char16_t *",
        pDevMode: "void *",
        pSepFile: "char16_t *",
        pPrintProcessor: "char16_t *",
        pDataType: "char16_t *",
        pParameters: "char16_t *",
        pSecurityDescriptor: "void *",
        Attributes: "uint32_t",
        Priority: "uint32_t",
        DefaultPriority: "uint32_t",
        StartTime: "uint32_t",
        UntilTime: "uint32_t",
        Status: "uint32_t",
        cJobs: "uint32_t",
        AveragePPM: "uint32_t"
      })
    );
    api = {
      advapi32: {
        RegOpenKeyExW: advapi32.func(
          "int __stdcall RegOpenKeyExW(void *hKey, const char16_t *lpSubKey, uint32_t ulOptions, uint32_t samDesired, _Out_ void **phkResult)"
        ),
        RegQueryValueExW: advapi32.func(
          "int __stdcall RegQueryValueExW(void *hKey, const char16_t *lpValueName, void *lpReserved, _Out_ uint32_t *lpType, _Out_ uint8_t *lpData, _Inout_ uint32_t *lpcbData)"
        ),
        RegCloseKey: advapi32.func("int __stdcall RegCloseKey(void *hKey)")
      },
      winspool: {
        EnumPrintersW: winspool.func(
          "int __stdcall EnumPrintersW(uint32_t Flags, const char16_t *Name, uint32_t Level, _Out_ uint8_t *pPrinterEnum, uint32_t cbBuf, _Out_ uint32_t *pcbNeeded, _Out_ uint32_t *pcReturned)"
        )
      },
      PRINTER_INFO_2W
    };
    return api;
  } catch (error) {
    api = null;
    log.warn(`Llamadas nativas no disponibles: ${String(error)}`);
    return null;
  }
}
function readMachineGuid() {
  if (process.platform !== "win32") return "";
  const context = loadApi();
  if (!context) return "";
  let key = null;
  try {
    const keyOut = [null];
    const opened = context.advapi32.RegOpenKeyExW(
      { hKey: HKEY_LOCAL_MACHINE },
      "SOFTWARE\\Microsoft\\Cryptography",
      KEY_QUERY_VALUE,
      KEY_QUERY_VALUE,
      keyOut
    );
    if (opened !== 0 || !keyOut[0]) return "";
    key = keyOut[0];
    const type = [0];
    const size = [512];
    const data = Buffer.alloc(Number(size[0]));
    const queried = context.advapi32.RegQueryValueExW(
      key,
      "MachineGuid",
      null,
      type,
      data,
      size
    );
    if (queried !== 0 || Number(type[0]) !== REG_SZ) return "";
    const bytes = Number(size[0]);
    if (bytes <= 0) return "";
    const text = data.toString("utf16le", 0, bytes).replace(/\0+$/, "");
    return text.trim().toLowerCase();
  } catch {
    return "";
  } finally {
    if (key) {
      try {
        context.advapi32.RegCloseKey(key);
      } catch {
      }
    }
  }
}
function enumPrintersNative() {
  if (process.platform !== "win32") return [];
  const context = loadApi();
  if (!context) return [];
  const koffi = loadKoffi();
  try {
    const flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
    const needed = [0];
    const returned = [0];
    const first = context.winspool.EnumPrintersW(flags, null, 2, null, 0, needed, returned);
    if (first === 0 && Number(needed[0]) === 0) return [];
    const size = Math.max(Number(needed[0]), 1);
    const buffer = Buffer.alloc(size);
    if (!context.winspool.EnumPrintersW(flags, null, 2, buffer, size, needed, returned)) {
      return [];
    }
    const count = Math.max(Number(returned[0]), 0);
    if (count === 0) return [];
    const entries = koffi.decode(
      buffer,
      context.PRINTER_INFO_2W,
      count
    );
    const printers = [];
    for (const entry of entries) {
      const name = typeof entry.pPrinterName === "string" ? entry.pPrinterName : "";
      if (!name) continue;
      printers.push({
        name,
        driver: typeof entry.pDriverName === "string" ? entry.pDriverName : "",
        isDefault: (Number(entry.Attributes ?? 0) & PRINTER_ATTRIBUTE_DEFAULT) !== 0
      });
    }
    return printers;
  } catch (error) {
    log.warn(`EnumPrintersW fall\xF3: ${String(error)}`);
    return [];
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  enumPrintersNative,
  readMachineGuid
});
