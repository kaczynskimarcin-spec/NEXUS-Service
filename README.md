# NEXUS Service

System do obsługi zleceń dla firm instalacyjnych i serwisowych, m.in. z branży klimatyzacji, pomp ciepła i instalacji elektrycznych. Automatyzuje proces od przyjęcia zgłoszenia po zakończenie wizyty i przygotowanie protokołu.

![Pulpit NEXUS Service](docs/screeny/pulpit.png)

## Funkcje

- Analiza zgłoszeń e-mail przez OpenAI i automatyczne tworzenie zleceń.
- Dobór technika oraz terminu na podstawie kompetencji, dostępności, godzin pracy i nieobecności.
- Zatwierdzanie przydziału przez koordynatora i powiadomienia e-mail.
- Harmonogram zespołu, mapa wizyt i mobilny widok technika.
- Historia klientów i urządzeń, protokoły PDF oraz przypomnienia o przeglądach.
- Wyceny z możliwością akceptacji lub odrzucenia przez klienta.
- Kontrola dostępu dla administratora, koordynatora i technika.

## Automatyzacja

E-mail → n8n (IMAP) → analiza OpenAI → zlecenie i propozycja terminu → zatwierdzenie → n8n (SMTP).

Backend przechowuje stan zleceń i kolejkę powiadomień w PostgreSQL. Ponowne dostarczenie wiadomości jest obsługiwane na podstawie identyfikatora e-maila, a baza chroni przed nakładającymi się wizytami technika.

![Automatyczne przetwarzanie zgłoszeń](docs/screeny/wiadomosci.png)

![Mapa wizyt](docs/screeny/mapa.png)

[Więcej zrzutów ekranu](docs/screeny/) obejmuje kalendarz, widok mobilny, wyceny i powiadomienia. Zrzuty przedstawiają przykładowe dane.

## Technologie

- **Backend:** Java 25, Spring Boot, Spring Security, REST API
- **Frontend:** React, TypeScript, Vite, MapLibre GL
- **Baza danych:** PostgreSQL, Flyway
- **Integracje:** n8n, OpenAI API, IMAP/SMTP, OpenStreetMap
- **Infrastruktura:** Docker Compose, Caddy
- **Testy:** JUnit, Testcontainers

## Uruchomienie lokalne

Wymagany jest Docker z Docker Compose.

1. Skopiuj `.env.example` do `.env` i uzupełnij wymagane wartości.
2. Uruchom aplikację:

   ```bash
   docker compose up -d --build
   ```

3. Otwórz [localhost:8090](http://localhost:8090) i zaloguj się skonfigurowanym kontem administratora.
4. Dodaj techników oraz ich kompetencje w zakładce Zespół.

Do pełnej automatyzacji potrzebna jest konfiguracja skrzynki pocztowej w n8n i klucz OpenAI API.

Konfiguracja poczty, HTTPS, kopie zapasowe i aktualizacje są opisane w [dokumentacji wdrożenia](docs/WDROZENIE.md). Zobacz też [instrukcję obsługi](INSTRUKCJA.md).

## Testy

Testy integracyjne backendu wymagają działającego Dockera.

```bash
cd backend
./mvnw test
```
