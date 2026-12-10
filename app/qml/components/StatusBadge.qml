import QtQuick
import Theme

Rectangle {
    id: root
    property string status: "scheduled"

    implicitWidth: label.implicitWidth + 16
    implicitHeight: 22
    radius: 11
    color: Theme.statusColor(root.status)

    Text {
        id: label
        anchors.centerIn: parent
        text: Theme.statusLabel(root.status)
        color: "white"
        font.pixelSize: Theme.fontCaption
        font.bold: true
    }
}
