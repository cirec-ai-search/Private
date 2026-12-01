import requests

def get_token():
    resp = requests.post(
        "http://localhost:8000/api/auth/login",
        json={"email": "als@cirec.net", "password": "YOUR_ADMIN_PASSWORD"}
    )
    resp.raise_for_status()
    return resp.json()["access_token"]

token = get_token()
print("TOKEN:", token)

headers = {"Authorization": f"Bearer {token}"}

resp = requests.get("http://localhost:8000/api/auth/me", headers=headers)
print("STATUS:", resp.status_code)
print("BODY:", resp.text)