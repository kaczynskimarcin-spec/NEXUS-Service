package pl.nexus.order;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.format.DateTimeFormatter;
import org.openpdf.text.Document;
import org.openpdf.text.Font;
import org.openpdf.text.PageSize;
import org.openpdf.text.Paragraph;
import org.openpdf.text.Phrase;
import org.openpdf.text.Rectangle;
import org.openpdf.text.pdf.PdfPCell;
import org.openpdf.text.pdf.PdfPTable;
import org.openpdf.text.pdf.PdfWriter;
import org.librepdf.openpdf.fonts.Liberation;

final class ProtocolPdf {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd.MM.yyyy");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm");

    private ProtocolPdf() {}

    static byte[] render(WorkOrder o) {
        try {
            Font normal = Liberation.SANS.create(10);
            Font bold = Liberation.SANS_BOLD.create(10);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            Document doc = new Document(PageSize.A4, 50, 50, 50, 50);
            PdfWriter.getInstance(doc, out);
            doc.open();
            doc.add(new Paragraph("Protokół serwisowy " + OrderService.number(o), Liberation.SANS_BOLD.create(16)));

            PdfPTable t = new PdfPTable(new float[] {1, 3});
            t.setWidthPercentage(100);
            t.setSpacingBefore(20);
            row(t, bold, normal, "Klient", o.client.name);
            row(t, bold, normal, "Adres", o.client.address);
            row(t, bold, normal, "Telefon", o.client.phone);
            if (o.device != null) {
                row(t, bold, normal, "Urządzenie", o.device.label());
                row(t, bold, normal, "Nr seryjny", o.device.serialNumber);
                row(t, bold, normal, "Lokalizacja", o.device.location);
            }
            row(t, bold, normal, "Rodzaj", switch (o.type) {
                case REPAIR -> "Naprawa";
                case INSPECTION -> "Przegląd";
                case INSTALLATION -> "Montaż";
            });
            row(t, bold, normal, "Technik", o.technician.fullName);
            row(t, bold, normal, "Rozpoczęcie", o.startedAt.format(TIME));
            row(t, bold, normal, "Zakończenie", o.completedAt.format(TIME));
            row(t, bold, normal, "Zgłoszenie", o.description);
            row(t, bold, normal, "Wykonane prace", o.workDone);
            if (o.device != null && o.device.nextInspectionOn != null) {
                row(t, bold, normal, "Kolejny przegląd", o.device.nextInspectionOn.format(DATE));
            }
            doc.add(t);

            PdfPTable signatures = new PdfPTable(2);
            signatures.setWidthPercentage(100);
            signatures.setSpacingBefore(70);
            for (String who : new String[] {"Podpis technika", "Podpis klienta"}) {
                PdfPCell c = new PdfPCell(new Phrase("..............................\n" + who, normal));
                c.setBorder(Rectangle.NO_BORDER);
                signatures.addCell(c);
            }
            doc.add(signatures);
            doc.close();
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void row(PdfPTable t, Font bold, Font normal, String label, String value) {
        for (Phrase p : new Phrase[] {new Phrase(label, bold),
                new Phrase(value == null || value.isBlank() ? "-" : value, normal)}) {
            PdfPCell c = new PdfPCell(p);
            c.setPadding(6);
            t.addCell(c);
        }
    }
}
