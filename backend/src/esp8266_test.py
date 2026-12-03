
import urllib.request

ESP8266_IP = "192.168.1.4"

def send_command(command):
    url = "http://" + ESP8266_IP + "/" + command

    try:
        with urllib.request.urlopen(url, timeout=5) as response:
            result = response.read().decode("utf-8")
            print(result)

    except Exception as error:
        print("Connection failed:", error)

send_command("status")
send_command("unlock")
send_command("lock")

