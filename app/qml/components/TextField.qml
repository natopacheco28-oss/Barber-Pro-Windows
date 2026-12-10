import QtQuick
import QtQuick.Controls
import Theme

TextField {
    id: control
    implicitHeight: 42
    leftPadding: 12
    rightPadding: 12
    placeholderTextColor: Theme.textSecondary
    color: Theme.text
    font.pixelSize: Theme.fontBody
    background: Rectangle {
        radius: Theme.radiusSmall
        color: Theme.surface
        border.width: control.activeFocus ? 2 : 1
        border.color: control.activeFocus ? Theme.accent : Theme.border
    }
}
