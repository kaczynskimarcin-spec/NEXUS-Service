package pl.nexus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import pl.nexus.client.Geocoder;
import pl.nexus.client.InspectionReminders;
import pl.nexus.order.SlotFinder;
import pl.nexus.user.AppUser;
import pl.nexus.user.Role;
import pl.nexus.user.UserRepository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class FlowTest {

    static final String KEY = "test-key-0123456789";
    static final HttpServer OPENAI = startOpenAi();
    static volatile Map<String, Object> analysis;
    static volatile String lastPrompt;
    static final List<String> geocoded = new java.util.concurrent.CopyOnWriteArrayList<>();

    @Container
    @ServiceConnection
    static final PostgreSQLContainer DB = new PostgreSQLContainer("postgres:18.7-bookworm")
            .withCommand("postgres", "-c", "fsync=off");

    @Autowired MockMvc mvc;
    @Autowired JsonMapper json;
    @Autowired JdbcClient jdbc;
    @Autowired UserRepository users;
    @Autowired InspectionReminders reminders;
    @Autowired SlotFinder slots;

    AppUser jan;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry r) {
        r.add("nexus.openai.url", () -> "http://localhost:" + OPENAI.getAddress().getPort());
        r.add("nexus.openai.key", () -> "test");
        r.add("nexus.geocoding-url", () -> "");
        r.add("nexus.integration-key", () -> KEY);
        r.add("nexus.admin-email", () -> "admin@nexus.test");
        r.add("nexus.admin-password", () -> "admin-password");
    }

    static HttpServer startOpenAi() {
        try {
            HttpServer s = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            s.createContext("/responses", ex -> {
                lastPrompt = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                JsonMapper m = new JsonMapper();
                byte[] out = analysis == null ? new byte[0] : m.writeValueAsBytes(Map.of("output", List.of(
                        Map.of("type", "reasoning"),
                        Map.of("type", "message", "content", List.of(
                                Map.of("type", "output_text", "text", m.writeValueAsString(analysis)))))));
                ex.sendResponseHeaders(analysis == null ? 500 : 200, out.length == 0 ? -1 : out.length);
                ex.getResponseBody().write(out);
                ex.close();
            });
            s.createContext("/search", ex -> {
                geocoded.add(ex.getRequestURI().getQuery());
                byte[] out = "[{\"lat\":\"52.23\",\"lon\":\"20.99\",\"display_name\":\"x\"}]".getBytes();
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(200, out.length);
                ex.getResponseBody().write(out);
                ex.close();
            });
            s.start();
            return s;
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    @AfterAll
    static void stop() {
        OPENAI.stop(0);
    }

    @BeforeEach
    void clean() {
        jdbc.sql("truncate quote_item, quote, incoming_email, notification, work_order, device, client, absence cascade").update();
        jdbc.sql("delete from app_user where role <> 'ADMIN'").update();
        jan = technician("jan@nexus.test", Category.HVAC);
        analysis = analysis(true, null);
    }

    @Test
    void emailBecomesFinishedOrder() throws Exception {
        long client = ok(admin("POST", "/api/clients", Map.of("name", "Biuro Łąka", "email", "Biuro@Firma.pl"))).get("id").asLong();
        long device = ok(admin("POST", "/api/clients/" + client + "/devices", Map.of("category", "HVAC",
                "manufacturer", "Mitsubishi", "inspectionIntervalMonths", 12, "nextInspectionOn", "2020-01-01"))).get("id").asLong();
        analysis = analysis(true, device);
        analysis.put("summary", "Klimatyzacja nie chłodzi <b>");

        assertThat(ok(email("m1")).get("status").asString()).isEqualTo("PROCESSED");
        ok(email("m1")); // ponowne dostarczenie
        assertThat(lastPrompt).contains("Mitsubishi");
        JsonNode orders = ok(admin("GET", "/api/orders", null));
        assertThat(orders.size()).isEqualTo(1);
        JsonNode order = orders.get(0);
        String path = "/api/orders/" + order.get("id").asLong();
        assertThat(order.get("status").asString()).isEqualTo("PROPOSED");
        assertThat(order.get("device").get("id").asLong()).isEqualTo(device);
        assertThat(order.get("technician").get("id").asLong()).isEqualTo(jan.id);
        assertThat(order.toString()).doesNotContain("passwordHash");

        // technik nie widzi zlecenia przed zatwierdzeniem
        assertThat(ok(as(jan, "GET", "/api/orders", null)).size()).isZero();
        assertThat(as(jan, "GET", path, null).getStatus()).isEqualTo(404);
        ok(admin("POST", path + "/confirm", null));
        assertThat(admin("POST", path + "/confirm", null).getStatus()).isEqualTo(409);

        JsonNode mails = ok(integration("/api/integration/notifications/claim", null));
        assertThat(mails.valueStream().map(m -> m.get("recipient").asString()))
                .containsExactlyInAnyOrder("biuro@firma.pl", "jan@nexus.test");
        assertThat(mails.valueStream().map(m -> m.get("html").asString())).allSatisfy(html -> assertThat(html)
                .contains("cid:logo", "Termin</td>", "Klimatyzacja nie chłodzi &lt;b&gt;").doesNotContain("<b>"));
        assertThat(mails.get(0).get("logo").asString()).startsWith("iVBOR"); // PNG
        // n8n pyta co minutę: kolejne odpytania nie mogą zająć całej puli połączeń (10)
        for (int i = 0; i < 12; i++) {
            assertThat(ok(integration("/api/integration/notifications/claim", null)).size()).isZero();
        }

        AppUser other = technician("ola@nexus.test", Category.PV);
        assertThat(as(other, "POST", path + "/start", null).getStatus()).isEqualTo(404);
        ok(as(jan, "POST", path + "/start", null));
        assertThat(as(jan, "GET", path + "/protocol", null).getStatus()).isEqualTo(409);
        ok(as(jan, "POST", path + "/complete", Map.of("workDone", "Uzupełniono czynnik, sprawdzono szczelność")));

        MockHttpServletResponse pdf = as(jan, "GET", path + "/protocol", null);
        assertThat(pdf.getStatus()).isEqualTo(200);
        try (var reader = new org.openpdf.text.pdf.PdfReader(pdf.getContentAsByteArray())) {
            assertThat(new org.openpdf.text.pdf.parser.PdfTextExtractor(reader).getTextFromPage(1))
                    .contains("Biuro Łąka", "szczelność");
        }
        // naprawa nie przesuwa terminu przeglądu
        assertThat(ok(admin("GET", "/api/devices/" + device, null)).get("nextInspectionOn").asString()).isEqualTo("2020-01-01");
        assertThat(ok(admin("GET", "/api/dashboard", null)).get("totals").get("doneLast30Days").asLong()).isEqualTo(1);
    }

    @Test
    void inspectionPlansNextOneAndRemindsOnce() throws Exception {
        long client = ok(admin("POST", "/api/clients", Map.of("name", "A", "email", "a@a.pl"))).get("id").asLong();
        long device = ok(admin("POST", "/api/clients/" + client + "/devices", Map.of("category", "HVAC",
                "manufacturer", "LG", "inspectionIntervalMonths", 6, "nextInspectionOn", LocalDate.now().plusDays(3).toString()))).get("id").asLong();
        reminders.send();
        reminders.send();
        assertThat(ok(integration("/api/integration/notifications/claim", null)).size()).isEqualTo(1);

        String path = "/api/orders/" + ok(admin("POST", "/api/orders", Map.of("clientId", client, "deviceId", device,
                "category", "HVAC", "type", "INSPECTION", "urgent", false, "description", "Przegląd"))).get("id").asLong();
        ok(admin("POST", path + "/confirm", null));
        ok(as(jan, "POST", path + "/start", null));
        ok(as(jan, "POST", path + "/complete", Map.of("workDone", "OK")));
        assertThat(ok(admin("GET", "/api/devices/" + device, null)).get("nextInspectionOn").asString())
                .isEqualTo(LocalDate.now().plusMonths(6).toString());
    }

    @Test
    void failedAnalysisCanBeRetriedAndNewClientIsCreated() throws Exception {
        analysis = null;
        JsonNode failed = ok(email("m2"));
        assertThat(failed.get("status").asString()).isEqualTo("FAILED");
        analysis = analysis(true, 999_999L); // obce id urządzenia jest pomijane
        JsonNode retried = ok(admin("POST", "/api/emails/" + failed.get("id").asLong() + "/analyze", null));
        assertThat(retried.get("status").asString()).isEqualTo("PROCESSED");
        JsonNode order = ok(admin("GET", "/api/orders/" + retried.get("orderId").asLong(), null));
        assertThat(order.get("client").get("email").asString()).isEqualTo("biuro@firma.pl");
        assertThat(order.get("device").isNull()).isTrue();

        analysis = analysis(false, null);
        assertThat(ok(email("m3")).get("status").asString()).isEqualTo("IGNORED");
        assertThat(ok(admin("GET", "/api/orders", null)).size()).isEqualTo(1);

        // usunięcie wiadomości nie usuwa zlecenia
        String mail = "/api/emails/" + failed.get("id").asLong();
        assertThat(as(jan, "DELETE", mail, null).getStatus()).isEqualTo(403);
        ok(admin("DELETE", mail, null));
        assertThat(admin("DELETE", mail, null).getStatus()).isEqualTo(404);
        assertThat(ok(admin("GET", "/api/emails", null)).size()).isEqualTo(1);
        assertThat(ok(admin("GET", "/api/orders", null)).size()).isEqualTo(1);
    }

    @Test
    void technicianCannotBeDoubleBookedOrBookedWhenAbsent() throws Exception {
        long client = ok(admin("POST", "/api/clients", Map.of("name", "A"))).get("id").asLong();
        Map<String, Object> request = Map.of("clientId", client, "category", "HVAC", "type", "REPAIR",
                "urgent", false, "description", "x");
        JsonNode first = ok(admin("POST", "/api/orders", request));
        JsonNode second = ok(admin("POST", "/api/orders", request));
        assertThat(second.get("startsAt").asString()).isEqualTo(first.get("endsAt").asString());

        String schedule = "/api/orders/" + second.get("id").asLong() + "/schedule";
        MockHttpServletResponse clash = admin("POST", schedule, Map.of("technicianId", jan.id,
                "startsAt", first.get("startsAt").asString(), "endsAt", first.get("endsAt").asString()));
        assertThat(clash.getStatus()).isEqualTo(409);
        assertThat(clash.getContentAsString(StandardCharsets.UTF_8)).contains("Technik ma już wizytę");

        LocalDate day = LocalDate.parse(first.get("startsAt").asString().substring(0, 10));
        ok(admin("POST", "/api/absences", Map.of("userId", jan.id, "startsOn", day.toString(), "endsOn", day.toString())));
        assertThat(admin("POST", "/api/orders/" + first.get("id").asLong() + "/confirm", null).getStatus()).isEqualTo(409);
        assertThat(ok(admin("POST", "/api/orders", request)).get("startsAt").asString()).doesNotStartWith(day.toString());
    }

    @Test
    void slotsRespectHoursWeekendsAndSkills() {
        LocalDateTime fridayEvening = LocalDateTime.of(2030, 1, 4, 15, 20);
        assertThat(fridayEvening.getDayOfWeek()).isEqualTo(DayOfWeek.FRIDAY);
        assertThat(slots.find(Category.HVAC, true, fridayEvening).orElseThrow().startsAt())
                .isEqualTo(LocalDateTime.of(2030, 1, 7, 8, 0));
        assertThat(slots.find(Category.HVAC, true, fridayEvening.with(LocalTime.of(9, 5))).orElseThrow().startsAt())
                .isEqualTo(LocalDateTime.of(2030, 1, 4, 10, 0));
        assertThat(slots.find(Category.PV, true, fridayEvening)).isEmpty();
        // święta: Nowy Rok 2027 (piątek), Poniedziałek Wielkanocny 2027, Boże Ciało 2027
        for (var e : Map.of("2026-12-31", "2027-01-04", "2027-03-26", "2027-03-30", "2027-05-26", "2027-05-28").entrySet()) {
            assertThat(slots.find(Category.HVAC, false, LocalDate.parse(e.getKey()).atTime(10, 0)).orElseThrow().startsAt())
                    .isEqualTo(LocalDate.parse(e.getValue()).atTime(8, 0));
        }
    }

    @Test
    void clientDecidesOnQuoteOnce() throws Exception {
        long client = ok(admin("POST", "/api/clients", Map.of("name", "A", "email", "a@a.pl"))).get("id").asLong();
        long order = ok(admin("POST", "/api/orders", Map.of("clientId", client, "category", "PV", "type", "REPAIR",
                "urgent", false, "description", "x"))).get("id").asLong();
        Map<String, Object> items = Map.of("items", List.of(
                Map.of("name", "Czynnik", "quantity", 1.5, "unitPrice", 99.99, "vatRate", 23),
                Map.of("name", "Robocizna", "quantity", 2, "unitPrice", 100, "vatRate", 8)));
        JsonNode quote = ok(admin("POST", "/api/orders/" + order + "/quotes", items));
        ok(admin("PUT", "/api/quotes/" + quote.get("id").asLong(), items));
        assertThat(quote.get("gross").decimalValue()).isEqualByComparingTo("400.49");
        String link = "/api/public/quotes/" + quote.get("token").asString();
        assertThat(call(json("GET", link, null)).getStatus()).isEqualTo(404); // szkic jest niewidoczny
        ok(admin("POST", "/api/quotes/" + quote.get("id").asLong() + "/send", null));
        assertThat(ok(call(json("GET", link, null))).get("items").size()).isEqualTo(2);
        ok(call(json("POST", link + "/accept", null).with(csrf())));
        assertThat(call(json("POST", link + "/reject", null).with(csrf())).getStatus()).isEqualTo(409);
        assertThat(ok(admin("GET", "/api/orders/" + order + "/quotes", null)).get(0).get("status").asString()).isEqualTo("ACCEPTED");
    }

    @Test
    void addressOfClientWithActiveOrderIsLocatedOnce() throws Exception {
        Geocoder geocoder = new Geocoder(jdbc, "http://localhost:" + OPENAI.getAddress().getPort());
        long client = ok(admin("POST", "/api/clients", Map.of("name", "Tajna Nazwa", "address", "ul. Prosta 52 & 1, Łódź"))).get("id").asLong();
        geocoder.run();
        assertThat(geocoded).isEmpty(); // brak zlecenia
        ok(admin("POST", "/api/orders", Map.of("clientId", client, "category", "HVAC", "type", "REPAIR",
                "urgent", false, "description", "x")));
        geocoder.run();
        geocoder.run();
        assertThat(geocoded).hasSize(1);
        assertThat(geocoded.getFirst()).contains("q=Prosta 52 & 1, Łódź").doesNotContain("Tajna");
        assertThat(ok(admin("GET", "/api/clients/" + client, null)).get("latitude").asDouble()).isEqualTo(52.23);
        ok(admin("PUT", "/api/clients/" + client, Map.of("name", "Tajna Nazwa", "address", "Inna 1")));
        geocoder.run();
        assertThat(geocoded).hasSize(2);
    }

    @Test
    void accessIsRestricted() throws Exception {
        assertThat(call(json("GET", "/api/orders", null)).getStatus()).isEqualTo(401);
        assertThat(call(json("POST", "/api/integration/emails", Map.of())).getStatus()).isEqualTo(401);
        for (String path : List.of("/api/clients", "/api/users", "/api/dashboard", "/api/emails", "/api/users/technicians")) {
            assertThat(as(jan, "GET", path, null).getStatus()).as(path).isEqualTo(403);
        }
        jan.active = false;
        users.save(jan);
        assertThat(as(jan, "GET", "/api/orders", null).getStatus()).isEqualTo(401);
        assertThat(call(request(HttpMethod.POST, "/api/auth/login").with(csrf())
                .param("username", "admin@nexus.test").param("password", "admin-password")).getStatus()).isEqualTo(204);
        assertThat(call(request(HttpMethod.POST, "/api/auth/login").with(csrf())
                .param("username", "admin@nexus.test").param("password", "wrong")).getStatus()).isEqualTo(401);
    }

    // --- pomocnicze ---

    AppUser technician(String email, Category skill) {
        AppUser u = new AppUser();
        u.email = email;
        u.passwordHash = "x";
        u.fullName = email;
        u.role = Role.TECHNICIAN;
        u.skills = Set.of(skill);
        return users.save(u);
    }

    static Map<String, Object> analysis(boolean request, Long deviceId) {
        Map<String, Object> a = new java.util.HashMap<>(Map.of("serviceRequest", request, "category", "HVAC",
                "type", "REPAIR", "urgent", false, "summary", "Klimatyzacja nie chłodzi"));
        a.put("deviceId", deviceId);
        a.put("clientName", null);
        a.put("phone", null);
        a.put("address", null);
        return a;
    }

    MockHttpServletResponse email(String id) throws Exception {
        return integration("/api/integration/emails", Map.of("messageId", id, "from", "\"Biuro\" <Biuro@firma.pl>",
                "subject", "Awaria", "text", "Klimatyzacja Mitsubishi przestała chłodzić."));
    }

    MockHttpServletResponse integration(String path, Object body) throws Exception {
        return call(json("POST", path, body).header("X-Api-Key", KEY));
    }

    MockHttpServletResponse admin(String method, String path, Object body) throws Exception {
        return as(users.findByEmail("admin@nexus.test").orElseThrow(), method, path, body);
    }

    MockHttpServletResponse as(AppUser u, String method, String path, Object body) throws Exception {
        return call(json(method, path, body).with(user(u.email).roles(u.role.name())).with(csrf()));
    }

    MockHttpServletRequestBuilder json(String method, String path, Object body) {
        MockHttpServletRequestBuilder b = request(HttpMethod.valueOf(method), path);
        return body == null ? b : b.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
    }

    MockHttpServletResponse call(MockHttpServletRequestBuilder b) throws Exception {
        return mvc.perform(b).andReturn().getResponse();
    }

    JsonNode ok(MockHttpServletResponse r) throws Exception {
        String body = r.getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getStatus()).as(body).isEqualTo(200);
        return json.readTree(body.isEmpty() ? "null" : body);
    }
}
