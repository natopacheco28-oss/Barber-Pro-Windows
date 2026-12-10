import QtQuick
import QtQuick.Controls
import Theme

Button {
    id: control
    property bool danger: false
    property bool subtle: false

    implicitHeight: 40
    leftPadding: 18
    rightPadding: 18
    font.pixelSize: Theme.fontBody
    font.bold: true

    contentItem: Text {
        text: control.text
        color: control.subtle ? Theme.accent : "#FFFFFF"
        font: control.font
        horizontalAlignment: Text.AlignHCenter
        verticalAlignment: Text.AlignVCenter
    }

    background: Rectangle {
        radius: Theme.radiusSmall
        color: control.hovered
               ? (control.danger ? "#C03A47" : (control.subtle ? Theme.accentSoft : Theme.accentDark))
               : (control.danger ? Theme.danger : (control.subtle ? "transparent" : Theme.accent))
        border.width: control.subtle ? 1 : 0
        border.color: Theme.accent
        opacity: control.enabled ? 1 : 0.5
        // El fondo NO debe interceptar el clic: el Button maneja el mouse.
        // (Un MouseArea aqui dentro se queda el clic y onClicked nunca llega.)
    }
}
