import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Dialogs
import Theme
import "../components"

Item {
    id: root
    property var profile: ({})
    property var ticket: ({})

    function refresh() {
        profile = SettingsCtl.businessProfile()
        ticket = SettingsCtl.ticketSettings()
        nameField.text = profile.name || ""
        addressField.text = profile.address || ""
        phoneField.text = profile.phone || ""
        whatsappField.text = profile.whatsapp || ""
        emailField.text = profile.email || ""
        currencyField.text = profile.currency || "MXN"
        openTimeField.text = profile.open_time || "09:00"
        closeTimeField.text = profile.close_time || "20:00"
        durationField.text = String(profile.default_duration || 30)
        footerField.text = ticket.footer || ""
        headerNoteField.text = ticket.header_note || ""
        printerCombo.model = ticket.printers && ticket.printers.length > 0 ? ticket.printers : ["(predeterminada de Windows)"]
        var pidx = ticket.printers ? ticket.printers.indexOf(ticket.printer_name) : -1
        printerCombo.currentIndex = pidx >= 0 ? pidx : 0
        paperCombo.currentIndex = ticket.width_chars === 32 ? 0 : 1
        logoSwitch.checked = ticket.show_logo === true
        autoCutSwitch.checked = ticket.auto_cut !== false
        reminderEnabled.checked = SettingsCtl.getValue("notifications.reminders_enabled") !== false
        reminderMinutes.text = String(SettingsCtl.getValue("notifications.reminder_minutes") || 60)
        countryField.text = SettingsCtl.getValue("whatsapp.country_code") || "52"
        confirmTemplate.text = SettingsCtl.getValue("whatsapp.confirm_template") || ""
        reminderTemplate.text = SettingsCtl.getValue("whatsapp.reminder_template") || ""
    }

    Component.onCompleted: refresh()

    FileDialog {
        id: logoPicker
        title: "Seleccionar logotipo"
        nameFilters: ["Imágenes (*.png *.jpg *.jpeg *.bmp *.webp)"]
        onAccepted: {
            var path = selectedFile.toString()
            if (path.startsWith("file:///")) path = path.substring(8)
            else if (path.startsWith("file://")) path = path.substring(7)
            var r = SettingsCtl.setLogoFromPath(decodeURIComponent(path))
            msg.show(r.ok ? "Logotipo actualizado." : (r.error || "No se pudo copiar el logotipo."), !r.ok)
        }
    }

    Dialog {
        id: previewDialog
        modal: true
        width: 420
        title: "Vista previa del ticket"
        background: Rectangle { color: "#ffffff"; radius: 14; border.color: "#e6e9ef" }
        standardButtons: Dialog.Ok
        contentItem: ScrollView {
            implicitHeight: 420
            TextArea {
                readOnly: true
                font.family: "Consolas"
                font.pixelSize: 12
                text: SettingsCtl.ticketPreview()
            }
        }
    }

    Dialog {
        id: printDialog
        title: "Imprimir prueba"
        modal: true
        width: 420
        background: Rectangle { color: "#ffffff"; radius: 14; border.color: "#e6e9ef" }
        standardButtons: Dialog.Ok
        property string message: ""
        property bool ok: true
        contentItem: Text {
            text: printDialog.message
            color: printDialog.ok ? Theme.text : Theme.danger
            wrapMode: Text.WordWrap
        }
    }

    Rectangle {
        id: msg
        property string text: ""
        property bool isError: false
        function show(t, e) { msg.text = t; msg.isError = e; msgTimer.restart() }
        anchors.bottom: parent.bottom
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.bottomMargin: 16
        z: 100
        visible: text !== ""
        radius: 8
        color: isError ? Theme.dangerSoft : Theme.successSoft
        width: msgText.implicitWidth + 32
        height: 40
        Text { id: msgText; anchors.centerIn: parent; text: msg.text; color: msg.isError ? Theme.danger : Theme.success }
        Timer { id: msgTimer; interval: 3500; onTriggered: msg.text = "" }
    }

    ScrollView {
        anchors.fill: parent
        contentWidth: availableWidth
        clip: true

        ColumnLayout {
            width: parent.width
            spacing: Theme.spacing

            Text { text: "Ajustes"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text }

            // ------- Negocio -------
            SectionCard {
                Layout.fillWidth: true
                title: "Datos del negocio"

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 16
                    Rectangle {
                        width: 84; height: 84; radius: 42
                        color: Theme.accentSoft
                        clip: true
                        Image {
                            anchors.fill: parent
                            anchors.margins: 6
                            source: root.profile.logo_path ? "file:///" + root.profile.logo_path : ""
                            fillMode: Image.PreserveAspectFit
                            visible: root.profile.logo_path !== ""
                        }
                        Text { anchors.centerIn: parent; text: "✂"; font.pixelSize: 30; color: Theme.accent; visible: !root.profile.logo_path }
                    }
                    ColumnLayout {
                        spacing: 6
                        PrimaryButton { text: "Cambiar logotipo…"; subtle: true; onClicked: logoPicker.open() }
                        Text { text: "PNG o JPG. Se imprimirá en blanco y negro."; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    }
                }

                GridLayout {
                    columns: 2
                    columnSpacing: 12
                    rowSpacing: 8
                    Layout.fillWidth: true
                    TextField { id: nameField; placeholderText: "Nombre comercial *"; Layout.fillWidth: true }
                    TextField { id: phoneField; placeholderText: "Teléfono" }
                    TextField { id: whatsappField; placeholderText: "WhatsApp" }
                    TextField { id: emailField; placeholderText: "Correo" }
                    TextField { id: addressField; placeholderText: "Dirección"; Layout.columnSpan: 2 }
                    TextField { id: currencyField; placeholderText: "Moneda (MXN)" }
                    RowLayout {
                        Text { text: "Abre"; color: Theme.textSecondary }
                        TextField { id: openTimeField; placeholderText: "09:00"; Layout.preferredWidth: 80 }
                        Text { text: "Cierra"; color: Theme.textSecondary }
                        TextField { id: closeTimeField; placeholderText: "20:00"; Layout.preferredWidth: 80 }
                        Text { text: "Duración por defecto (min)"; color: Theme.textSecondary }
                        TextField { id: durationField; Layout.preferredWidth: 70; inputMethodHints: Qt.ImhDigitsOnly }
                    }
                }
                PrimaryButton {
                    text: "Guardar datos del negocio"
                    Layout.alignment: Qt.AlignRight
                    onClicked: {
                        var r = SettingsCtl.saveBusinessProfile({
                            name: nameField.text, address: addressField.text,
                            phone: phoneField.text, whatsapp: whatsappField.text,
                            email: emailField.text, currency: currencyField.text,
                            open_time: openTimeField.text, close_time: closeTimeField.text,
                            default_duration: durationField.text
                        })
                        msg.show(r.ok ? "Datos guardados." : r.error, !r.ok)
                        if (r.ok) root.refresh()
                    }
                }
            }

            // ------- Ticket e impresión -------
            SectionCard {
                Layout.fillWidth: true
                title: "Ticket e impresora térmica"
                RowLayout {
                    Layout.fillWidth: true
                    spacing: 12
                    ColumnLayout {
                        Layout.fillWidth: true
                        Text { text: "Ancho de papel"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        Combo { id: paperCombo; Layout.fillWidth: true; model: ["58 mm (32 columnas)", "80 mm (48 columnas)"] }
                    }
                    ColumnLayout {
                        Layout.fillWidth: true
                        Text { text: "Impresora"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        Combo { id: printerCombo; Layout.fillWidth: true }
                    }
                }
                TextField { id: headerNoteField; placeholderText: "Nota bajo el nombre del negocio (opcional)"; Layout.fillWidth: true }
                TextField { id: footerField; placeholderText: "Mensaje al pie del ticket"; Layout.fillWidth: true }
                RowLayout {
                    spacing: 18
                    Switch { id: logoSwitch; text: "Imprimir logotipo" }
                    Switch { id: autoCutSwitch; text: "Corte automático de papel" }
                }
                RowLayout {
                    spacing: 10
                    PrimaryButton {
                        text: "Guardar ticket"
                        onClicked: {
                            var printers = ticket.printers || []
                            var selected = printers.length > 0 && printerCombo.currentIndex >= 0 ? printers[printerCombo.currentIndex] : ""
                            var r = SettingsCtl.saveTicketSettings({
                                footer: footerField.text,
                                header_note: headerNoteField.text,
                                width_chars: paperCombo.currentIndex === 0 ? 32 : 48,
                                printer_name: selected,
                                show_logo: logoSwitch.checked,
                                auto_cut: autoCutSwitch.checked
                            })
                            msg.show(r.ok ? "Ticket guardado." : r.error, !r.ok)
                        }
                    }
                    PrimaryButton { text: "Vista previa"; subtle: true; onClicked: previewDialog.open() }
                    PrimaryButton {
                        text: "Imprimir prueba"
                        subtle: true
                        onClicked: {
                            var r = SettingsCtl.testPrint()
                            printDialog.ok = r.ok
                            printDialog.message = r.message
                            printDialog.open()
                        }
                    }
                }
            }

            // ------- Notificaciones -------
            SectionCard {
                Layout.fillWidth: true
                title: "Notificaciones y recordatorios"
                RowLayout {
                    Layout.fillWidth: true
                    Switch { id: reminderEnabled; text: "Recordatorios de citas" }
                    Text { text: "Avisar con (minutos de anticipación):"; color: Theme.textSecondary }
                    TextField { id: reminderMinutes; Layout.preferredWidth: 80; inputMethodHints: Qt.ImhDigitsOnly }
                    PrimaryButton {
                        text: "Guardar"
                        subtle: true
                        onClicked: {
                            SettingsCtl.setValue("notifications.reminders_enabled", reminderEnabled.checked)
                            SettingsCtl.setValue("notifications.reminder_minutes", parseInt(reminderMinutes.text) || 60)
                            msg.show("Notificaciones guardadas.", false)
                        }
                    }
                }
            }

            // ------- WhatsApp -------
            SectionCard {
                Layout.fillWidth: true
                title: "WhatsApp (recordatorios manuales)"
                Text { text: "El mensaje se abre en WhatsApp con el texto listo; tú presionas Enviar. Variables: {cliente} {negocio} {fecha} {hora} {servicio} {barbero} {precio}" ; color: Theme.textSecondary; wrapMode: Text.WordWrap; Layout.fillWidth: true; font.pixelSize: Theme.fontCaption }
                RowLayout {
                    Text { text: "Clave de país"; color: Theme.textSecondary }
                    TextField { id: countryField; Layout.preferredWidth: 80 }
                }
                Text { text: "Plantilla de confirmación"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                TextArea { id: confirmTemplate; Layout.fillWidth: true; Layout.preferredHeight: 64; wrapMode: TextEdit.Wrap }
                Text { text: "Plantilla de recordatorio"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                TextArea { id: reminderTemplate; Layout.fillWidth: true; Layout.preferredHeight: 64; wrapMode: TextEdit.Wrap }
                PrimaryButton {
                    text: "Guardar plantillas"
                    Layout.alignment: Qt.AlignRight
                    onClicked: {
                        var r = WhatsAppCtl.saveConfig({
                            country_code: countryField.text,
                            confirm_template: confirmTemplate.text,
                            reminder_template: reminderTemplate.text
                        })
                        msg.show(r.ok ? "Plantillas guardadas." : "Error al guardar", !r.ok)
                    }
                }
            }
        }
    }
}
