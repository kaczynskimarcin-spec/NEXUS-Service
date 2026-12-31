package pl.nexus.mail;

import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.web.util.HtmlUtils;

/**
 * Wersja HTML powiadomienia. Akapity rozdziela pusta linia, "Etykieta: wartość" to wiersz tabeli, a sam adres
 * po etykiecie to przycisk. Style są w atrybutach, bo programy pocztowe pomijają arkusze.
 */
final class MailHtml {

    private static final Pattern ROW = Pattern.compile("(\\p{Lu}[\\p{L} ]{2,24}): (.+)");
    private static final String FONT = "font-family:'Segoe UI',Helvetica,Arial,sans-serif;";

    private MailHtml() {}

    static String render(String subject, String body) {
        StringBuilder content = new StringBuilder();
        for (String block : body.strip().split("\\R\\s*\\R")) {
            StringBuilder rows = new StringBuilder();
            StringBuilder text = new StringBuilder();
            StringBuilder buttons = new StringBuilder();
            for (String line : block.strip().split("\\R")) {
                Matcher row = ROW.matcher(line);
                if (!row.matches()) {
                    text.append(text.isEmpty() ? "" : "<br>").append(escape(line));
                } else if (row.group(2).matches("https?://\\S+")) {
                    buttons.append("""
                            <p style="margin:0 0 24px"><a href="%s" style="display:inline-block;padding:13px 24px;\
                            border-radius:10px;background:#6532dc;color:#ffffff;font-weight:600;text-decoration:none">%s</a></p>
                            """.formatted(escape(row.group(2)), escape(row.group(1))));
                } else {
                    rows.append("""
                            <tr><td width="110" valign="top" style="padding:12px 16px 12px 0;border-bottom:1px solid #e5e2ee;color:#615c70">%s</td>\
                            <td valign="top" style="padding:12px 0;border-bottom:1px solid #e5e2ee;font-weight:600">%s</td></tr>
                            """.formatted(escape(row.group(1)), escape(row.group(2))));
                }
            }
            if (!rows.isEmpty()) {
                content.append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:0 0 24px;")
                        .append(FONT).append("font-size:16px;line-height:24px;color:#15121f\">").append(rows).append("</table>");
            }
            if (!text.isEmpty()) {
                content.append("<p style=\"margin:0 0 24px\">").append(text).append("</p>");
            }
            content.append(buttons);
        }
        return """
                <!DOCTYPE html>
                <html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
                <body style="margin:0;background:#f8f7fc">
                <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background:#f8f7fc"><tr><td align="center" style="padding:32px 12px">
                <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e5e2ee;border-radius:14px">
                <tr><td style="padding:36px 32px 12px;%1$sfont-size:16px;line-height:25px;color:#15121f">
                <h1 style="margin:0 0 24px;font-size:23px;line-height:30px">%2$s</h1>
                %3$s</td></tr>
                <tr><td style="padding:24px 32px 28px;border-top:1px solid #e5e2ee">
                <table role="presentation" cellpadding="0" cellspacing="0"><tr>
                <td style="padding-right:14px"><img src="cid:logo" width="45" height="36" alt="" style="display:block;border:0"></td>
                <td style="%1$sfont-size:14px;line-height:20px;color:#615c70"><strong style="font-size:18px;color:#15121f">NEXUS</strong><br>Service</td>
                </tr></table></td></tr>
                </table></td></tr></table></body></html>
                """.formatted(FONT, escape(subject), content);
    }

    private static String escape(String s) {
        return HtmlUtils.htmlEscape(s, "UTF-8");
    }
}
