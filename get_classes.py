import sqlite3
import json
import os

db_path = os.path.join('instance', 'military.db')
if not os.path.exists(db_path):
    print("Database not found.")
else:
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    cursor.execute("SELECT results FROM analysis WHERE status='done'")
    
    unique_classes = set()
    for row in cursor.fetchall():
        try:
            results = json.loads(row[0])
            summary = results.get('summary', [])
            for item in summary:
                unique_classes.add(item.get('class'))
        except:
            pass
            
    conn.close()
    
    if unique_classes:
        sorted_classes = sorted(list(unique_classes))
        print(f"Detected Classes ({len(sorted_classes)}):")
        for i, cls in enumerate(sorted_classes, 1):
            print(f"{i}. {cls}")
    else:
        print("No classes detected yet in the database.")
