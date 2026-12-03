
import requests

ESP8266_IP = "192.168.1.20"

def unlock_door():

    try:
        response = requests.get(
            f"http://{ESP8266_IP}/unlock",
            timeout=3
        )

        print("ESP8266:", response.text)

    except Exception as error:
        print("Unlock command failed:", error)


def lock_door():

    try:
        response = requests.get(
            f"http://{ESP8266_IP}/lock",
            timeout=3
        )

        print("ESP8266:", response.text)

    except Exception as error:
        print("Lock command failed:", error)


# Test access control
name = input("Enter name: ")

authorized_users = ["User1", "User2", "User3"]

if name in authorized_users:

    print("Access Granted")
    unlock_door()

else:

    print("Access Denied")
    lock_door()
