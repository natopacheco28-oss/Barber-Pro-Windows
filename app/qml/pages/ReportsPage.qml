import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property string period: "month"
    property var summary: ({})
    property var income: []
    property var topServices: []
    property var ranking: []

    function refresh() {
        summary = ReportsCtl.summary(period)
        income = ReportsCtl.incomeByDay(period === "today" ? "7d" : period)
        topServices = ReportsCtl.topServices(period)
        ranking = ReportsCtl.barberRanking(period)
        barChart.requestPaint()
    }

    Component.onCompleted: refresh()

    ColumnLayout {
        anchors.fill: parent
        spacing: Theme.spacing

        RowLayout {
            Layout.fillWidth: true
            Text { text: "Reportes"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text; Layout.fillWidth: true }
            Repeater {
                model: [["today","Hoy"],["7d","7 días"],["30d","30 días"],["month","Este mes"],["prev_month","Mes anterior"]]
                delegate: Button {
                    required property var modelData
                    text: modelData[1]
                    checkable: true
                    checked: root.period === modelData[0]
                    font.pixelSize: Theme.fontCaption
                    onClicked: { root.period = modelData[0]; root.refresh() }
                    background: Rectangle { radius: 8; color: parent.checked ? Theme.accent : Theme.surface; border.color: Theme.border }
                    contentItem: Text { text: parent.text; color: parent.checked ? "white" : Theme.text; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter; font: parent.font }
                }
            }
        }

        RowLayout {
            Layout.fillWidth: true
            spacing: Theme.spacing
            StatCard { Layout.fillWidth: true; title: "Ingresos"; value: Theme.money(root.summary.income || 0); icon: "💵"; accent: Theme.success }
            StatCard { Layout.fillWidth: true; title: "Tickets"; value: String(root.summary.tickets || 0); icon: "🧾"; accent: Theme.accent; subtitle: "Ticket prom. " + Theme.money(root.summary.avg_ticket || 0) }
            StatCard { Layout.fillWidth: true; title: "Clientes atendidos"; value: String(root.summary.clients || 0); icon: "👤"; accent: Theme.gold }
            StatCard { Layout.fillWidth: true; title: "Servicios realizados"; value: String(root.summary.services_done || 0); icon: "✂"; accent: "#8B5CF6" }
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.spacing

            SectionCard {
                Layout.fillWidth: true
                Layout.fillHeight: true
                title: "Ingresos por día"
                Canvas {
                    id: barChart
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    onPaint: {
                        var ctx = getContext("2d")
                        ctx.clearRect(0, 0, width, height)
                        var data = root.income
                        if (!data || data.length === 0) {
                            ctx.fillStyle = "#6B7688"
                            ctx.font = "13px sans-serif"
                            ctx.fillText("Sin ventas en el período", 10, height / 2)
                            return
                        }
                        var maxV = 1
                        for (var i = 0; i < data.length; i++) maxV = Math.max(maxV, data[i].total)
                        var slot = width / data.length
                        var barW = Math.max(8, slot * 0.6)
                        for (var j = 0; j < data.length; j++) {
                            var h = (data[j].total / maxV) * (height - 34)
                            var x = j * slot + (slot - barW) / 2
                            var y = height - 20 - h
                            ctx.fillStyle = "#4778E8"
                            ctx.beginPath()
                            if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, barW, h, 4); ctx.fill() } else { ctx.fillRect(x, y, barW, h) }
                            ctx.fillStyle = "#6B7688"
                            ctx.font = "10px sans-serif"
                            ctx.fillText(String(data[j].day).substring(5), x, height - 6)
                        }
                    }
                }
            }

            SectionCard {
                Layout.preferredWidth: 320
                Layout.fillHeight: true
                title: "Servicios más vendidos"
                Repeater {
                    model: root.topServices
                    delegate: RowLayout {
                        required property var modelData
                        Layout.fillWidth: true
                        Text { text: modelData.name; color: Theme.text; Layout.fillWidth: true; elide: Text.ElideRight }
                        Text { text: "× " + modelData.times; color: Theme.textSecondary }
                        Text { text: Theme.money(modelData.revenue); color: Theme.text; font.bold: true }
                    }
                }
                Text { visible: root.topServices.length === 0; text: "Sin ventas aún."; color: Theme.textSecondary }
            }
        }

        SectionCard {
            Layout.fillWidth: true
            title: "Comparativa de barberos"
            RowLayout {
                Layout.fillWidth: true
                Text { text: "BARBERO"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; Layout.fillWidth: true }
                Text { text: "CORTES"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; Layout.preferredWidth: 80 }
                Text { text: "INGRESOS"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; Layout.preferredWidth: 110; horizontalAlignment: Text.AlignRight }
                Text { text: "COMISIÓN"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; Layout.preferredWidth: 110; horizontalAlignment: Text.AlignRight }
            }
            Repeater {
                model: root.ranking
                delegate: RowLayout {
                    required property var modelData
                    Layout.fillWidth: true
                    Layout.preferredHeight: 34
                    Text { text: modelData.name; color: Theme.text; Layout.fillWidth: true }
                    Text { text: String(modelData.cuts); color: Theme.text; Layout.preferredWidth: 80 }
                    Text { text: Theme.money(modelData.revenue); color: Theme.text; Layout.preferredWidth: 110; horizontalAlignment: Text.AlignRight }
                    Text { text: Theme.money(modelData.commission); color: Theme.gold; font.bold: true; Layout.preferredWidth: 110; horizontalAlignment: Text.AlignRight }
                }
            }
            Text { visible: root.ranking.length === 0; text: "Aún no hay ventas registradas en el período."; color: Theme.textSecondary }
        }
    }
}
