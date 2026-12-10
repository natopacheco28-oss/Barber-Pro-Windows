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
        color: control.danger
               ? (control.hovered ? "#C03A47" : Theme.danger)
               : control.subtle
                   ? (control.hovered ? Theme.accentSoft : "transparent")
                   : (control.hovered ? Theme.accentDark : Theme.accent)
        border.width: control.subtle ? 1 : 0
        border.color: Theme.accent
        opacity: control.enabled ? 1 : 0.5
    }
}
