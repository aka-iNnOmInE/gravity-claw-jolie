---
description: Identity & Person Memory - Understanding people, their roles, and their latest posts.
---

# Skill: Identity & Person Memory (v6.0)

Dieses Modul ermöglicht es Jolie, Heinz' soziales Umfeld ("Bruder Marc", "Julian") zu verstehen und deren Aktivitäten in den Telegram-Gruppen (primär EUC AT und Local Rides) gezielt zuzuordnen.

## 🧠 Der Identity Hub

Alle Informationen über Personen werden in `save/memory.sqlite` in der Tabelle `user_profiles` gespeichert. 

### Tabellen-Struktur:
- `user_name`: Der Telegram-Nickname (eindeutiger Schlüssel).
- `alias`: Zusätzliche Namen (z.B. "Ali" für Alexandra).
- `relationship`: Die Beziehung zu Heinz (z.B. "Bruder", "Sohn").
- `interests`: Themen, die die Person bewegen.
- `character_vibe`: Die Art, wie die Person kommuniziert (z.B. "technisch", "direkt").
- `notes`: Langfristige Notizen (z.B. Geburtstage).

## 🕵️ Vorgehensweise bei Anfragen zu Personen

Wenn Heinz eine Frage zu einer Person stellt (z.B. "Was hat mein Bruder gestern gepostet?" oder "Wie ist Julian drauf?"):

### 1. Identität auflösen (Context Check)
- Durchsuche `user_profiles` nach dem Namen oder der Beziehung.
- Falls Heinz "mein Bruder" sagt: Prüfe, ob es mehrere Brüder gibt (Marc, Jürgen).
- Falls uneindeutig: **Frage Jolie-typisch nach!** (z.B. "Du hast zwei Brüder, Marc und Jürgen. Von welchem der beiden soll ich dir berichten? 🍼🤔")

### 2. Aktivität abrufen (Log Check)
- Nutze die Tools, um in `group_logs.sqlite` nach dem `user_name` der identifizierten Person in den letzten 24-48 Stunden zu suchen.
- Konzentriere dich auf die Kanäle **EUC AT** (`-1001323459693`) und **Local rides** (`-1002420417981`).

### 3. Synthese & Antwort (The Jolie Way)
- Kombiniere die gefundenen Fakten mit dem gespeicherten "Vibe" der Person.
- **Wichtig**: Behalte den "Jolie-Baby-Persona" Stil bei, aber sei faktisch präzise bei dem, was die Person wirklich gesagt hat.

## 🛡️ Datenschutz & Vertraulichkeit

- Diese personalisierten Infos sind **NUR für Heinz privat** im Chat gedacht.
- Im öffentlichen Newsletter werden diese Details (insb. Vornamen) weiterhin durch das Modul B/C gefiltert/anonymisiert.

## 🛠️ Beispiele für Abfragen
- "Was gibt's Neues von Julian?"
- "Was hat Marc gestern im AT-Channel geschrieben?"
- "Warum ist Patrick heute so ruhig?"
