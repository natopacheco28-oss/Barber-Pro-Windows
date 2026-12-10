import QtQuick
import QtQuick.Layouts
import Theme

Rectangle {
    id: root
    property string title: ""
    property string value: "0"
    property string subtitle: ""
    property string icon: "●"
    property color accent: Theme.accent

    implicitHeight: 96
    radius: Theme.radius
    color: Theme.surface
    border.color: Theme.border
    border.width: 1

    RowLayout {
        anchors.fill: parent
        anchors.margins: 16
        spacing: 14

        Rectangle {
            width: 52; height: 52; radius: 14
            color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.12)
            Text {
                anchors.centerIn: parent
                text: root.icon
                font.pixelSize: 22
                color: root.accent
            }
        }

        ColumnLayout {
            spacing: 2
            Text { text: root.title; color: Theme.textSecondary; font.pixelSize: Theme.fontBody }
            Text { text: root.value; color: Theme.text; font.pixelSize: 24; font.bold: true }
            Text {
                text: root.subtitle
                color: Theme.textSecondary
                font.pixelSize: Theme.fontCaption
                visible: root.subtitle !== ""
            }
        }
    }
}
