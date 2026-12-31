# NEXUS Service

System dla firm instalacyjno-serwisowych. Klient pisze e-mail, AI odczytuje zgłoszenie, system tworzy zlecenie
i proponuje technika z terminem. Koordynator zatwierdza, technik realizuje, a na końcu powstaje protokół PDF
i termin kolejnego przeglądu.

Backend: Java 25, Spring Boot, PostgreSQL. Interfejs: React. Poczta: n8n. Analiza wiadomości: OpenAI API.

## Uruchomienie

1. Skopiuj `.env.example` do `.env` i uzupełnij wartości.
2. `docker compose up -d --build`
3. Otwórz http://localhost:8090 i zaloguj się kontem z `ADMIN_EMAIL` i `ADMIN_PASSWORD`.
4. W zakładce Zespół dodaj techników wraz z kompetencjami. Bez nich system nie zaproponuje terminu.

## Poczta (n8n)

1. Otwórz http://localhost:5679 i załóż konto właściciela.
2. W `.env` wpisz `MAIL_FROM` i `MAIL_PASSWORD` (dla Gmaila hasło aplikacji, dla innej poczty także serwery i porty). Jeśli skrzynka służy też do prywatnej poczty, ustaw `MAIL_SUBJECT`, np. `NEXUS`: odbierane będą tylko maile z tym słowem w temacie.
3. Podłącz skrzynkę:

   ```
   docker compose up -d
   docker compose exec n8n node /workflows/polacz-poczte.mjs
   docker compose restart n8n
   ```

W samym n8n nie trzeba nic ustawiać. Ponowne uruchomienie skryptu nadpisuje oba workflow wersją z repozytorium.

Użyj osobnej skrzynki na zgłoszenia: treść każdej nowej wiadomości trafia do OpenAI.

## Jak to działa

- Wiadomości, których nie udało się przeanalizować, czekają w zakładce Wiadomości.
- Propozycja terminu: wolne 2 godziny od poniedziałku do piątku, w godzinach pracy technika. Pilne od najbliższej
  pełnej godziny, pozostałe od następnego dnia. Święta trzeba wpisać jako nieobecności.
- Przypomnienie o przeglądzie wychodzi 14 dni przed terminem, codziennie o 8:00.
- Mapa wizyt: adresy klientów z aktywnym zleceniem (sam adres, bez nazwy) trafiają do OpenStreetMap Nominatim,
  a podkład mapy pochodzi z OpenFreeMap.
  Ustalanie położenia wyłącza puste `GEOCODING_URL=` w `.env`.
- Role: administrator (wszystko), koordynator (wszystko poza kontami), technik (tylko własne zatwierdzone zlecenia).

Aplikacja i n8n są dostępne tylko z tego komputera. Aby wpuścić techników i klientów (linki do wycen),
wystaw port 8090 przez reverse proxy z HTTPS i ustaw `APP_URL`.

## Testy

`cd backend && ./mvnw test` (wymaga działającego Dockera)
