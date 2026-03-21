import sqlite3

def update_prompt():
    db_path = 'save/scheduler.sqlite'
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    new_prompt = (
        'Erstelle eine umfassende Zusammenfassung der Ereignisse in den Telegram-Gruppen der letzten 24h. '
        'Nutze das Skill-Template "Telegram Newsletter". '
        'WICHTIG: Überspringe die Gruppe "My-Private-Office" komplett (Privatsphäre)! '
        'ANWEISUNGEN: 1. Headlines pro Thema. 2. Crisp 1-2 Sätze pro Summary. 3. Keine Prosa. '
        '4. Wortzähler am Ende: "Word Count: [Actual] / Target: 2000".'
    )
    
    cursor.execute('UPDATE scheduled_tasks SET prompt = ? WHERE name = ?', (new_prompt, 'Telegram Newsletter'))
    conn.commit()
    print(f"✅ Successfully updated prompt in {db_path}")
    conn.close()

if __name__ == "__main__":
    update_prompt()
