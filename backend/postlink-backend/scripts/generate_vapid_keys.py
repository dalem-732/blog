#!/usr/bin/env python3
import base64
import os
from cryptography.hazmat.primitives.asymmetric import ec

def generate_vapid_keys():
    private_key = ec.generate_private_key(ec.SECP256R1())
    # Приватный ключ: 32 байта
    private_numbers = private_key.private_numbers()
    private_raw = private_numbers.private_value.to_bytes(32, 'big')
    # Публичный ключ: 64 байта (x + y)
    public_numbers = private_key.public_key().public_numbers()
    x = public_numbers.x.to_bytes(32, 'big')
    y = public_numbers.y.to_bytes(32, 'big')
    public_raw = x + y

    private_b64 = base64.urlsafe_b64encode(private_raw).decode().rstrip('=')
    public_b64 = base64.urlsafe_b64encode(public_raw).decode().rstrip('=')
    return {'publicKey': public_b64, 'privateKey': private_b64}

if __name__ == '__main__':
    keys = generate_vapid_keys()
    env_path = '/app/.env'
    if os.path.exists(env_path):
        with open(env_path, 'a') as f:
            f.write(f"\nVAPID_PUBLIC_KEY={keys['publicKey']}\n")
            f.write(f"VAPID_PRIVATE_KEY={keys['privateKey']}\n")
        print("VAPID keys written to .env")
    else:
        print(f"VAPID_PUBLIC_KEY={keys['publicKey']}")
        print(f"VAPID_PRIVATE_KEY={keys['privateKey']}")