from datetime import datetime

name = "Madhuri"

with open("logs/access_log.txt", "a") as file:
    file.write(
        f"{name} - Access Granted - {datetime.now()}\n"
    )

print("Log saved successfully")