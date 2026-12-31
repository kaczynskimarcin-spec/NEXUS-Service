package pl.nexus.client;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Zamienia adresy klientów na współrzędne przez Nominatim (OpenStreetMap). Wysyła sam adres i tylko klientów
 * z aktywnym zleceniem. Zasady usługi: najwyżej jedno zapytanie na sekundę i zapamiętywanie wyników.
 */
@Component
public class Geocoder {

    record Address(Long id, String address) {}

    record Place(double lat, double lon) {}

    private static final Logger log = LoggerFactory.getLogger(Geocoder.class);

    private final JdbcClient jdbc;
    private final RestClient http;
    private final boolean enabled;

    public Geocoder(JdbcClient jdbc, @Value("${nexus.geocoding-url}") String url) {
        this.jdbc = jdbc;
        this.enabled = !url.isBlank();
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.http = RestClient.builder().baseUrl(url).requestFactory(factory)
                .defaultHeader("User-Agent", "service-visit-map/1.0").build();
    }

    /** Nominatim często nie znajduje adresu z "ul.", a bez tego skrótu tak. */
    static String query(String address) {
        return address.replaceAll("(?iU)\\b(ul\\.|ulica\\s)\\s*", "").strip();
    }

    @Scheduled(initialDelay = 10_000, fixedDelay = 30_000)
    public void run() throws InterruptedException {
        if (!enabled) {
            return;
        }
        jdbc.sql("""
                update client set latitude = null, longitude = null, geocoded_address = null
                where geocoded_address is distinct from address and geocoded_address is not null""").update();
        List<Address> missing = jdbc.sql("""
                select id, address from client c where address is not null and geocoded_address is null
                and exists (select 1 from work_order o where o.client_id = c.id and o.status not in ('DONE', 'CANCELLED'))
                order by id limit 20""").query(Address.class).list();
        for (Address a : missing) {
            try {
                Place[] found = http.get().uri(u -> u.path("/search").queryParam("format", "jsonv2")
                                .queryParam("limit", 1).queryParam("countrycodes", "pl").queryParam("q", "{q}").build(query(a.address())))
                        .retrieve().body(Place[].class);
                Place place = found == null || found.length == 0 ? null : found[0];
                // warunek na adres: mógł się zmienić w trakcie zapytania
                jdbc.sql("""
                        update client set latitude = :lat, longitude = :lon, geocoded_address = :address
                        where id = :id and address = :address""")
                        .param("lat", place == null ? null : place.lat(), java.sql.Types.DOUBLE)
                        .param("lon", place == null ? null : place.lon(), java.sql.Types.DOUBLE)
                        .param("address", a.address()).param("id", a.id()).update();
            } catch (RestClientException e) {
                log.warn("Usługa map nie odpowiada, kolejna próba później: {}", e.getClass().getSimpleName());
                return;
            }
            Thread.sleep(1100);
        }
    }
}
