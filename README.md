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
2. Zaimportuj workflow:

   ```
   docker compose exec n8n n8n import:workflow --separate --input=/workflows
   ```

3. W "NEXUS: odbiór zgłoszeń" ustaw dane IMAP, a w "NEXUS: wysyłka powiadomień" dane SMTP.
4. Opublikuj oba workflow.

Użyj osobnej skrzynki na zgłoszenia: treść każdej nowej wiadomości trafia do OpenAI.

## Jak to działa

- Wiadomości, których nie udało się przeanalizować, czekają w zakładce Wiadomości.
- Propozycja terminu: wolne 2 godziny od poniedziałku do piątku, w godzinach pracy technika. Pilne od najbliższej
  pełnej godziny, pozostałe od następnego dnia. Święta trzeba wpisać jako nieobecności.
- Przypomnienie o przeglądzie wychodzi 14 dni przed terminem, codziennie o 8:00.
- Mapa wizyt: adresy klientów z aktywnym zleceniem (sam adres, bez nazwy) trafiają do OpenStreetMap Nominatim.
  Wyłącza to puste `GEOCODING_URL=` w `.env`.
- Role: administrator (wszystko), koordynator (wszystko poza kontami), technik (tylko własne zatwierdzone zlecenia).

Aplikacja i n8n są dostępne tylko z tego komputera. Aby wpuścić techników i klientów (linki do wycen),
wystaw port 8090 przez reverse proxy z HTTPS i ustaw `APP_URL`.

## Testy

`cd backend && ./mvnw test` (wymaga działającego Dockera)
