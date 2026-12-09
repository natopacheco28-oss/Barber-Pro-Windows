import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
ApplicationWindow {
 id: root; visible: true; width: 1440; height: 900; minimumWidth: 1100; minimumHeight: 700
 title: "Barber Pro"; color: "#F3F6FA"; property bool logged: false
 Shortcut { sequence: "Ctrl+M"; onActivated: userDialog.open() }
 Shortcut { sequence: "Ctrl+P"; onActivated: masterDialog.open() }
 function doLogin() {
   if (authBridge.login(userField.text,passwordField.text)) { logged=true; loginError.text=""; passwordField.clear() }
   else loginError.text="Usuario o contraseña incorrectos."
 }
 Rectangle { anchors.fill: parent; color: "#F3F6FA"; visible: !root.logged
  ColumnLayout { anchors.centerIn: parent; width: 360; spacing: 14
   Label { text:"BARBER PRO"; font.pixelSize:30; font.bold:true; color:"#17243A"; Layout.alignment:Qt.AlignHCenter }
   Label { text:"Administración profesional de barberías"; color:"#68758A"; Layout.alignment:Qt.AlignHCenter }
   TextField { id:userField; text:"nato"; placeholderText:"Usuario"; Layout.fillWidth:true }
   TextField { id:passwordField; placeholderText:"Contraseña"; echoMode:TextInput.Password; Layout.fillWidth:true; onAccepted:root.doLogin() }
   Label { id:loginError; color:"#B42318"; Layout.fillWidth:true }
   Button { text:"Iniciar sesión"; Layout.fillWidth:true; onClicked:root.doLogin() }
  }
 }
 RowLayout { anchors.fill:parent; visible:root.logged; spacing:0
  Rectangle { Layout.preferredWidth:245; Layout.fillHeight:true; color:"#17243A"
   ColumnLayout { anchors.fill:parent; anchors.margins:20
    Label { text:"BARBER PRO"; color:"white"; font.pixelSize:22; font.bold:true }
    Label { text:"GESTIÓN INTEGRAL"; color:"#9DAFC7"; font.pixelSize:10 }
    Repeater { model:["Resumen","Agenda","Clientes","Servicios","Barberos","Caja","Fidelidad","Reportes","Notificaciones","Ajustes"]
     delegate:Button { Layout.fillWidth:true; text:modelData; flat:true; palette.buttonText:"white"; onClicked:pageTitle.text=modelData }
    }
    Item { Layout.fillHeight:true }
    Label { text:"Ctrl+M · Usuarios   Ctrl+P · Seguridad"; color:"#9DAFC7"; wrapMode:Text.WordWrap }
   }
  }
  ColumnLayout { Layout.fillWidth:true; Layout.fillHeight:true; spacing:0
   Rectangle { Layout.fillWidth:true; Layout.preferredHeight:76; color:"white"
    RowLayout { anchors.fill:parent; anchors.leftMargin:28; anchors.rightMargin:28
     Label { id:pageTitle; text:"Resumen"; font.pixelSize:24; font.bold:true; color:"#17243A" }
     Item { Layout.fillWidth:true }
     Label { text:"Barber Pro Windows"; color:"#68758A" }
    }
   }
   GridLayout { Layout.fillWidth:true; Layout.margins:28; columns:2
    Repeater { model:["Citas de hoy","Ingresos del día","Clientes registrados","Cortes por barbero"]
     delegate:Rectangle { Layout.fillWidth:true; Layout.preferredHeight:130; radius:14; color:"white"; border.color:"#E4E9F0"
      Column { anchors.left:parent.left; anchors.verticalCenter:parent.verticalCenter; anchors.margins:22
       Label { text:modelData; color:"#68758A" }
       Label { text:"—"; color:"#17243A"; font.pixelSize:28; font.bold:true }
      }
     }
    }
   }
   Label { text:"Interfaz base: los módulos comerciales se conectarán progresivamente a SQLite."; color:"#68758A"; Layout.margins:28; wrapMode:Text.WordWrap }
  }
 }
 Dialog { id:userDialog; title:"Cambiar usuario y contraseña"; modal:true; standardButtons:Dialog.Ok|Dialog.Cancel
  contentItem:ColumnLayout {
   TextField { id:newUser; placeholderText:"Nuevo usuario"; Layout.fillWidth:true }
   TextField { id:newPassword; placeholderText:"Nueva contraseña"; echoMode:TextInput.Password; Layout.fillWidth:true }
   Label { id:userMessage; color:"#B42318" }
  }
  onAccepted:{ userMessage.text=authBridge.changeLogin(newUser.text,newPassword.text); if(userMessage.text===""){newUser.clear();newPassword.clear()} }
 }
 Dialog { id:masterDialog; title:"Mantenimiento protegido"; modal:true; standardButtons:Dialog.Ok|Dialog.Cancel
  contentItem:ColumnLayout {
   Label { text:authBridge.needsMasterSetup()?"Configura la clave maestra inicial (mínimo 8 caracteres).":"Introduce la clave maestra."; wrapMode:Text.WordWrap }
   TextField { id:masterPassword; placeholderText:"Clave maestra"; echoMode:TextInput.Password; Layout.fillWidth:true }
   Label { id:masterMessage; color:"#B42318" }
  }
  onAccepted:{
   if(authBridge.needsMasterSetup()) masterMessage.text=authBridge.configureMaster(masterPassword.text)
   else masterMessage.text=authBridge.verifyMaster(masterPassword.text)?"Acceso autorizado. Panel de mantenimiento por implementar.":"Clave incorrecta."
   masterPassword.clear()
  }
 }
}
