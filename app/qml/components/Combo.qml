import QtQuick
import QtQuick.Controls
import Theme

ComboBox {
    id: control
    implicitHeight: 42
    font.pixelSize: Theme.fontBody
    background: Rectangle {
        radius: Theme.radiusSmall
        color: Theme.surface
        border.width: 1
        border.color: control.pressed ? Theme.accent : Theme.border
    }
    contentItem: Text {
        leftPadding: 12
        text: control.displayText
        font: control.font
        color: Theme.text
        verticalAlignment: Text.AlignVCenter
        elide: Text.ElideRight
    }
    delegate: ItemDelegate {
        width: control.width
        contentItem: Text {
            text: modelData
            color: Theme.text
            font: control.font
            verticalAlignment: Text.AlignVCenter
        }
        background: Rectangle {
            color: highlighted ? Theme.accentSoft : Theme.surface
        }
    }
}
