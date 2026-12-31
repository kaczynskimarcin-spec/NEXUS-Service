# Wdrożenie i utrzymanie NEXUS Service

Podstawowe uruchomienie opisano w [README](../README.md). Instrukcję dla użytkowników znajdziesz w [INSTRUKCJA.md](../INSTRUKCJA.md).

## Poczta (n8n)

1. Otwórz http://localhost:5679 i załóż konto właściciela.
2. W `.env` wpisz `MAIL_FROM` i `MAIL_PASSWORD` (dla Gmaila hasło aplikacji, dla innej poczty także serwery i porty). Jeśli skrzynka służy też do prywatnej poczty, ustaw `MAIL_SUBJECT`, np. `NEXUS`: odbierane będą tylko maile z tym słowem w temacie.
3. Podłącz skrzynkę:

   ```
   docker compose up -d
   docker compose exec n8n node /workflows/polacz-poczte.mjs
   docker compose restart n8n
   ```

W samym n8n nie trzeba nic ustawiać. Jeśli skrypt zgłosi błąd tuż po pierwszym starcie n8n, powtórz go po minucie. Ponowne uruchomienie skryptu nadpisuje oba workflow wersją z repozytorium.

Użyj osobnej skrzynki na zgłoszenia: treść każdej nowej wiadomości trafia do OpenAI.

## Jak to działa

- Wiadomości, których nie udało się przeanalizować, czekają w zakładce Wiadomości.
- Propozycja terminu: wolne 2 godziny od poniedziałku do piątku, w godzinach pracy technika. Pilne od najbliższej
  pełnej godziny, pozostałe od następnego dnia. Dni ustawowo wolne w Polsce są pomijane.
- Przypomnienie o przeglądzie wychodzi 14 dni przed terminem, codziennie o 8:00.
- Mapa wizyt: adresy klientów z aktywnym zleceniem (sam adres, bez nazwy) trafiają do OpenStreetMap Nominatim,
  a podkład mapy pochodzi z OpenFreeMap.
  Ustalanie położenia wyłącza puste `GEOCODING_URL=` w `.env`.
- Role: administrator (wszystko), koordynator (wszystko poza kontami), technik (tylko własne zatwierdzone zlecenia).

## Serwer z HTTPS

Bez tych kroków aplikacja działa tylko na komputerze, na którym ją uruchomiono: telefony techników i linki do wycen
wymagają publicznego adresu.

1. Na serwerze z Dockerem otwórz porty 80 i 443 i skieruj na niego domenę (rekord DNS A).
2. W `.env` ustaw `DOMAIN=serwis.firma.pl` i `APP_URL=https://serwis.firma.pl`.
3. `docker compose --profile https up -d --build`. Certyfikat powstaje sam.

n8n celowo nie jest publiczne. Z własnego komputera otworzysz je przez tunel: `ssh -L 5679:localhost:5679 serwer`.
Sieć musi przepuszczać porty pocztowe (993 i 465), co blokują niektóre sieci Wi-Fi i dostawcy serwerów.

## Kopia zapasowa

```
docker compose exec db pg_dump -U nexus -Fc -f /tmp/nexus.dump nexus
docker compose cp db:/tmp/nexus.dump nexus.dump
```

Przechowuj ją poza serwerem, razem z `.env`. Przywracanie (nadpisuje obecne dane):

```
docker compose stop backend
docker compose cp nexus.dump db:/tmp/nexus.dump
docker compose exec db pg_restore -U nexus -d nexus --clean --if-exists /tmp/nexus.dump
docker compose start backend
```

Aktualizacja: zrób kopię, a potem `git pull` i `docker compose up -d --build` (na serwerze z `--profile https`).
Jeśli zmieniły się pliki w `n8n/`, uruchom też ponownie skrypt poczty.
